import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  ROOF_MATERIALS,
  ValidationError,
  validateAndCalculate,
  type RoofMaterialKey,
} from './src/lib/rainwiseMath.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FLASK_API_URL = (process.env.FLASK_API_URL || '').replace(/\/$/, '');
const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function proxyToFlask(req: express.Request, res: express.Response): Promise<boolean> {
  if (!FLASK_API_URL) return false;
  try {
    const targetUrl = `${FLASK_API_URL}${req.originalUrl}`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }
    const resp = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: ['POST', 'PUT', 'PATCH'].includes(req.method) ? JSON.stringify(req.body || {}) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const text = await resp.text();
    res.status(resp.status);
    res.setHeader('Content-Type', resp.headers.get('content-type') || 'application/json');
    res.send(text);
    return true;
  } catch {
    return false;
  }
}

async function verifySupabaseSession(authHeader?: string): Promise<{ id: string; email: string; token: string } | null> {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!supabaseUrl || !apiKey) return null;
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (token.length < 20) return null;

  const resp = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: apiKey },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return null;
  const user = (await resp.json()) as { id?: string; email?: string };
  if (!user.id) return null;
  return { id: user.id, email: user.email || '', token };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  interface CachedWeatherEntry {
    expiresAt: number;
    payload: Record<string, unknown>;
  }
  const weatherCache = new Map<string, CachedWeatherEntry>();

  function wmoCodeToText(code?: number): string {
    if (code === undefined || code === null) return 'current sky conditions';
    if (code === 0) return 'clear sky';
    if (code <= 3) return 'partly cloudy';
    if (code === 45 || code === 48) return 'foggy conditions';
    if (code >= 51 && code <= 57) return 'drizzle';
    if (code >= 61 && code <= 67) return 'rain';
    if (code >= 71 && code <= 77) return 'snowfall';
    if (code >= 80 && code <= 82) return 'rain showers';
    if (code >= 95) return 'thunderstorms';
    return 'variable conditions';
  }

  function classifyUsAqi(aqi: number | null): string {
    if (aqi === null || !Number.isFinite(aqi)) return 'Unknown';
    if (aqi <= 50) return 'Good';
    if (aqi <= 100) return 'Moderate';
    if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
    if (aqi <= 200) return 'Unhealthy';
    if (aqi <= 300) return 'Very Unhealthy';
    return 'Hazardous';
  }

  async function fetchOpenMeteoLiveWeather(locationQuery: string) {
    let lat: number | null = null;
    let lon: number | null = null;
    let resolvedLabel = locationQuery;

    const coordMatch = locationQuery.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      lat = Number(coordMatch[1]);
      lon = Number(coordMatch[2]);
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        throw new Error('Coordinates must be valid latitude (-90..90) and longitude (-180..180).');
      }
      resolvedLabel = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    } else {
      const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
      geoUrl.searchParams.set('name', locationQuery);
      geoUrl.searchParams.set('count', '1');
      geoUrl.searchParams.set('language', 'en');
      geoUrl.searchParams.set('format', 'json');
      const geoResp = await fetch(geoUrl.toString(), { signal: AbortSignal.timeout(10000) });
      if (!geoResp.ok) throw new Error('Geocoding service returned an error.');
      const geoData = (await geoResp.json()) as { results?: Array<Record<string, unknown>> };
      const first = geoData.results?.[0];
      if (!first) {
        throw new Error(`No matching location found for "${locationQuery}".`);
      }
      lat = Number(first.latitude);
      lon = Number(first.longitude);
      resolvedLabel = [first.name, first.admin1, first.country].filter(Boolean).join(', ');
    }

    const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
    forecastUrl.searchParams.set('latitude', lat.toFixed(4));
    forecastUrl.searchParams.set('longitude', lon.toFixed(4));
    forecastUrl.searchParams.set('current', 'temperature_2m,precipitation,weather_code');
    forecastUrl.searchParams.set('hourly', 'precipitation_probability');
    forecastUrl.searchParams.set('daily', 'precipitation_probability_max');
    forecastUrl.searchParams.set('forecast_days', '1');
    forecastUrl.searchParams.set('timezone', 'auto');

    const aqiUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
    aqiUrl.searchParams.set('latitude', lat.toFixed(4));
    aqiUrl.searchParams.set('longitude', lon.toFixed(4));
    aqiUrl.searchParams.set('current', 'us_aqi,pm2_5,pm10');

    const [forecastResp, aqiResp] = await Promise.all([
      fetch(forecastUrl.toString(), { signal: AbortSignal.timeout(10000) }),
      fetch(aqiUrl.toString(), { signal: AbortSignal.timeout(10000) }),
    ]);

    if (!forecastResp.ok) throw new Error('Live weather forecast service returned an error.');

    const forecast = (await forecastResp.json()) as {
      current?: { time?: string; temperature_2m?: number; precipitation?: number; weather_code?: number };
      hourly?: { time?: string[]; precipitation_probability?: Array<number | null> };
      daily?: { precipitation_probability_max?: Array<number | null> };
    };

    const aqiData = aqiResp.ok
      ? ((await aqiResp.json()) as { current?: { us_aqi?: number; pm2_5?: number; pm10?: number } })
      : null;

    const currentTempC = forecast.current?.temperature_2m;
    const tempSummary =
      typeof currentTempC === 'number'
        ? `${Math.round(currentTempC)}°C / ${Math.round((currentTempC * 9) / 5 + 32)}°F`
        : '';

    const dailyMaxProb = forecast.daily?.precipitation_probability_max?.[0] ?? null;
    const hourlyProbs = forecast.hourly?.precipitation_probability || [];
    const currentHourPrefix = (forecast.current?.time || '').slice(0, 13);
    const currentHourIdx = (forecast.hourly?.time || []).findIndex((t) => t.startsWith(currentHourPrefix));
    const currentHourProb = currentHourIdx >= 0 ? (hourlyProbs[currentHourIdx] ?? null) : null;
    const rainPct =
      typeof dailyMaxProb === 'number'
        ? dailyMaxProb
        : typeof currentHourProb === 'number'
          ? currentHourProb
          : null;

    const skyText = wmoCodeToText(forecast.current?.weather_code);
    const currentPrecipMm = forecast.current?.precipitation ?? 0;
    const precipitationSummary =
      rainPct !== null
        ? `Up to ${rainPct}% precipitation probability today with ${skyText}${currentPrecipMm > 0 ? ` (${currentPrecipMm} mm/hr current rain)` : ''}.`
        : `Current conditions show ${skyText}.`;

    const aqiVal = typeof aqiData?.current?.us_aqi === 'number' ? Math.round(aqiData.current.us_aqi) : null;
    const aqiCategory = classifyUsAqi(aqiVal);
    const pm25 = aqiData?.current?.pm2_5;
    const pm10 = aqiData?.current?.pm10;
    const airQualitySummary =
      aqiVal !== null
        ? `Live US AQI is ${aqiVal} (${aqiCategory})${typeof pm25 === 'number' ? ` · PM2.5: ${pm25} µg/m³` : ''}${typeof pm10 === 'number' ? `, PM10: ${pm10} µg/m³` : ''}.`
        : 'Real-time air quality sensor data unavailable for this coordinate.';

    let harvestingGuidance = 'Ensure leaf screens and gutters are clear so incoming rain routes cleanly to your cistern.';
    if (aqiVal !== null && aqiVal > 100) {
      harvestingGuidance =
        'Elevated airborne particulates detected—verify your first-flush diverter is empty so initial roof wash stays out of storage.';
    } else if (rainPct !== null && rainPct >= 55) {
      harvestingGuidance =
        'Significant rain likelihood today—check downspout screens, first-flush drain valves, and tank overflow mesh ahead of runoff.';
    } else if (rainPct !== null && rainPct <= 20) {
      harvestingGuidance =
        'Low precipitation chance today—good dry window to inspect roof flashing, rinse inlet filters, and clean gutters.';
    }

    return {
      location: resolvedLabel,
      rainfallProbabilityPct: rainPct,
      precipitationSummary,
      temperatureSummary: tempSummary,
      aqiValue: aqiVal,
      aqiCategory,
      airQualitySummary,
      harvestingGuidance,
      providerLabel: 'Live Forecast & Air Quality · Open-Meteo',
      sources: [
        { title: 'Open-Meteo Weather Forecast API', uri: 'https://open-meteo.com/en/docs' },
        { title: 'Open-Meteo Air Quality API (US AQI)', uri: 'https://open-meteo.com/en/docs/air-quality-api' },
      ],
      fetchedAt: new Date().toISOString(),
    };
  }

  app.get('/api/local-weather', async (req, res) => {
    const location = String(req.query.location || '').trim();
    if (location.length < 2 || location.length > 120) {
      res.status(400).json({ error: 'Location query must be between 2 and 120 characters.' });
      return;
    }

    const cacheKey = location.toLowerCase();
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const ai = getGeminiClient();
    if (ai) {
      const prompt = [
        `Check the current real-time weather forecast (specifically rainfall / precipitation probability percentage today and current conditions) and current Air Quality Index (AQI and category) for: "${location}".`,
        'Return ONLY a raw JSON object (no markdown fences) with these exact keys:',
        '{',
        '  "resolvedLocation": "City, Region/Country",',
        '  "rainfallProbabilityPct": number (0-100, or null if unavailable),',
        '  "precipitationSummary": "short 1-sentence summary of rain probability and current sky/weather",',
        '  "temperatureSummary": "current temperature with unit, e.g. 14°C / 57°F",',
        '  "aqiValue": number (US AQI integer, or null if unavailable),',
        '  "aqiCategory": "Good | Moderate | Unhealthy for Sensitive Groups | Unhealthy | Very Unhealthy | Hazardous | Unknown",',
        '  "airQualitySummary": "short 1-sentence note on current air quality and particulates",',
        '  "harvestingGuidance": "short 1-sentence practical rainwater harvesting tip (e.g. first-flush readiness if AQI is elevated or rain is likely)"',
        '}',
      ].join('\n');

      for (const modelName of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              systemInstruction:
                'You are a meteorological and rainwater-harvesting data assistant. Always use Google Search to look up current real-time rainfall probability and AQI for the requested location. Never invent numbers; use null if an exact value cannot be verified.',
              tools: [{ googleSearch: {} }],
            },
          });

          const rawText = (response.text ?? '').trim();
          const cleanedJson = rawText
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();

          let parsed: Record<string, unknown> = {};
          try {
            parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
          } catch {
            const match = cleanedJson.match(/\{[\s\S]*\}/);
            if (match) {
              parsed = JSON.parse(match[0]) as Record<string, unknown>;
            }
          }

          const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
          const sources = groundingChunks
            .map((chunk) => chunk.web)
            .filter((w): w is { uri?: string; title?: string } => Boolean(w?.uri))
            .map((w) => ({
              title: w.title || w.uri || 'Web Source',
              uri: w.uri!,
            }))
            .filter((s, idx, arr) => arr.findIndex((other) => other.uri === s.uri) === idx)
            .slice(0, 5);

          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            const payload = {
              location: String(parsed.resolvedLocation || location),
              rainfallProbabilityPct:
                typeof parsed.rainfallProbabilityPct === 'number' ? parsed.rainfallProbabilityPct : null,
              precipitationSummary: String(parsed.precipitationSummary || ''),
              temperatureSummary: String(parsed.temperatureSummary || ''),
              aqiValue: typeof parsed.aqiValue === 'number' ? parsed.aqiValue : null,
              aqiCategory: String(parsed.aqiCategory || 'Unknown'),
              airQualitySummary: String(parsed.airQualitySummary || ''),
              harvestingGuidance: String(parsed.harvestingGuidance || ''),
              providerLabel: 'Grounded via Google Search',
              sources,
              fetchedAt: new Date().toISOString(),
            };
            weatherCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload });
            res.json(payload);
            return;
          }
        } catch {
          // Try next Gemini model or fall through to live Open-Meteo meteorological endpoints
        }
      }
    }

    try {
      const livePayload = await fetchOpenMeteoLiveWeather(location);
      weatherCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload: livePayload });
      res.json(livePayload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to retrieve live local weather and air quality.';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'rainwise-preview-api',
      flask_proxy: Boolean(FLASK_API_URL),
      supabase_configured: Boolean(
        (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
          (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
      ),
    });
  });

  app.get('/api/geocode', async (req, res) => {
    const query = String(req.query.q || '').trim();
    if (query.length < 2 || query.length > 120) {
      res.status(400).json({ error: 'Location query must be between 2 and 120 characters.' });
      return;
    }

    try {
      const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
      url.searchParams.set('name', query);
      url.searchParams.set('count', '5');
      url.searchParams.set('language', 'en');
      url.searchParams.set('format', 'json');

      const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Location geocoding provider returned an error.' });
        return;
      }
      const data = (await upstream.json()) as { results?: Array<Record<string, unknown>> };
      const results = (data.results || []).map((item) => {
        const parts = [item.name, item.admin1, item.country].filter(Boolean);
        return {
          id: item.id,
          name: item.name,
          admin1: item.admin1 || '',
          country: item.country || '',
          display_name: parts.join(', '),
          latitude: item.latitude,
          longitude: item.longitude,
          timezone: item.timezone || 'UTC',
        };
      });

      if (results.length === 0) {
        res.status(404).json({ error: `No matching places found for "${query}". Try a nearby city or enter rainfall manually.` });
        return;
      }
      res.json({ results });
    } catch {
      res.status(502).json({ error: 'Unable to reach location geocoding service. You can still enter rainfall manually.' });
    }
  });

  app.get('/api/rainfall', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const currentYear = new Date().getUTCFullYear();

    const periodParam = String(req.query.period || '').trim();
    let startYear: number;
    let endYear: number;

    if (periodParam === '1990-2025' || req.query.start_year || req.query.end_year) {
      startYear = req.query.start_year ? Number(req.query.start_year) : 1990;
      endYear = req.query.end_year ? Number(req.query.end_year) : Math.min(2025, currentYear - 1);
    } else if (req.query.year) {
      const yr = Number(req.query.year);
      startYear = yr;
      endYear = yr;
    } else {
      // Default to 1990-2025 historical climate average (clamped to completed calendar years)
      startYear = 1990;
      endYear = Math.min(2025, currentYear - 1);
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }
    if (
      !Number.isInteger(startYear) ||
      !Number.isInteger(endYear) ||
      startYear < 1950 ||
      endYear >= currentYear ||
      startYear > endYear
    ) {
      res.status(400).json({
        error: `Historical range must fall within completed calendar years 1950–${currentYear - 1}.`,
      });
      return;
    }

    const startDate = `${startYear}-01-01`;
    const endDate = `${endYear}-12-31`;
    const isMultiYear = endYear > startYear;

    try {
      const url = new URL('https://archive-api.open-meteo.com/v1/archive');
      url.searchParams.set('latitude', lat.toFixed(4));
      url.searchParams.set('longitude', lon.toFixed(4));
      url.searchParams.set('start_date', startDate);
      url.searchParams.set('end_date', endDate);
      url.searchParams.set('daily', 'precipitation_sum');
      url.searchParams.set('timezone', 'UTC');

      const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(25000) });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Historical rainfall archive returned an error.' });
        return;
      }

      const data = (await upstream.json()) as {
        latitude?: number;
        longitude?: number;
        daily?: { time?: string[]; precipitation_sum?: Array<number | null> };
      };
      const times = data.daily?.time || [];
      const precip = data.daily?.precipitation_sum || [];
      if (times.length === 0 || times.length !== precip.length) {
        res.status(502).json({ error: 'Historical rainfall provider returned incomplete daily observations.' });
        return;
      }

      const monthlyTotals = new Array<number>(12).fill(0);
      const monthYears = Array.from({ length: 12 }, () => new Set<string>());
      const allYears = new Set<string>();
      let validDays = 0;

      for (let i = 0; i < times.length; i++) {
        const val = precip[i];
        if (val === null || val === undefined) continue;
        const [yearStr, monthStr] = times[i].split('-');
        const monthIdx = Number(monthStr) - 1;
        if (monthIdx >= 0 && monthIdx < 12) {
          monthlyTotals[monthIdx] += Number(val);
          monthYears[monthIdx].add(yearStr);
          allYears.add(yearStr);
          validDays++;
        }
      }

      if (validDays === 0) {
        res.status(502).json({ error: 'No historical precipitation observations available for this coordinate.' });
        return;
      }

      const yearsObserved = Math.max(1, allYears.size);
      const monthlyValues = monthlyTotals.map((total, idx) => {
        const denom = isMultiYear ? Math.max(1, monthYears[idx].size) : 1;
        return Math.round((total / denom) * 10) / 10;
      });
      const annualTotal = Math.round(monthlyValues.reduce((acc, v) => acc + v, 0) * 10) / 10;

      res.json({
        latitude: data.latitude ?? lat,
        longitude: data.longitude ?? lon,
        year: endYear,
        start_year: startYear,
        end_year: endYear,
        years_observed: yearsObserved,
        is_multi_year_average: isMultiYear,
        start_date: startDate,
        end_date: endDate,
        period_label: isMultiYear
          ? `${startYear}–${endYear} (${yearsObserved}-Year Historical Mean)`
          : `${startDate} to ${endDate} (Observed Calendar Year ${endYear})`,
        source: isMultiYear
          ? `Open-Meteo Historical Weather Archive (ERA5 Reanalysis, ${startYear}–${endYear} Average)`
          : 'Open-Meteo Historical Weather Archive (ERA5 Reanalysis)',
        units: 'mm',
        valid_days: validDays,
        monthly_rainfall_mm: monthlyValues,
        annual_rainfall_mm: annualTotal,
      });
    } catch {
      res.status(502).json({ error: 'Failed to retrieve historical rainfall data. You can edit rainfall values manually.' });
    }
  });

  app.post('/api/calculate', async (req, res) => {
    try {
      const payload = req.body || {};
      const calculation = validateAndCalculate({
        location_name: payload.location_name,
        latitude: payload.latitude,
        longitude: payload.longitude,
        rainfall_source: payload.rainfall_source,
        rainfall_period: payload.rainfall_period,
        is_manual_rainfall: payload.is_manual_rainfall,
        roof_length_m: Number(payload.roof_length_m),
        roof_width_m: Number(payload.roof_width_m),
        roof_material: payload.roof_material as RoofMaterialKey,
        system_loss_rate: payload.system_loss_rate !== undefined ? Number(payload.system_loss_rate) : undefined,
        household_demand_l_day: Number(payload.household_demand_l_day),
        water_tariff_per_kl: payload.water_tariff_per_kl !== undefined ? Number(payload.water_tariff_per_kl) : undefined,
        monthly_rainfall_mm: Array.isArray(payload.monthly_rainfall_mm)
          ? payload.monthly_rainfall_mm.map(Number)
          : undefined,
        annual_rainfall_mm: payload.annual_rainfall_mm !== undefined ? Number(payload.annual_rainfall_mm) : undefined,
      });

      if (!payload.save) {
        res.json({ calculation, saved: false });
        return;
      }

      const sessionUser = await verifySupabaseSession(req.headers.authorization);
      if (!sessionUser) {
        res.status(401).json({ error: 'Valid Supabase session is required to save calculations.' });
        return;
      }

      const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
      const apiKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      const insertResp = await fetch(`${supabaseUrl}/rest/v1/calculations`, {
        method: 'POST',
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${sessionUser.token}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          user_id: sessionUser.id,
          location_name: calculation.location_name,
          latitude: calculation.latitude,
          longitude: calculation.longitude,
          rainfall_source: calculation.rainfall_source,
          rainfall_period: calculation.rainfall_period,
          rainfall_unit: calculation.rainfall_unit,
          is_manual_rainfall: calculation.is_manual_rainfall,
          roof_length_m: calculation.roof_length_m,
          roof_width_m: calculation.roof_width_m,
          roof_area_m2: calculation.roof_area_m2,
          roof_material: calculation.roof_material,
          runoff_coefficient: calculation.runoff_coefficient,
          system_loss_rate: calculation.system_loss_rate,
          annual_rainfall_mm: calculation.annual_rainfall_mm,
          monthly_rainfall_mm: calculation.monthly_rainfall_mm,
          household_demand_l_day: calculation.household_demand_l_day,
          gross_collection_l: calculation.gross_collection_l,
          usable_collection_l: calculation.usable_collection_l,
          avg_daily_collection_l: calculation.avg_daily_collection_l,
          recommended_tank_l: calculation.recommended_tank_l,
          harvesting_method: calculation.harvesting_method,
          indicative_cost: calculation.indicative_cost,
          estimated_annual_savings: calculation.estimated_annual_savings,
          assumptions: calculation.assumptions,
        }),
      });
      if (!insertResp.ok) {
        res.status(502).json({ error: 'Failed to save calculation to Supabase.' });
        return;
      }
      const rows = (await insertResp.json()) as unknown[];
      res.status(201).json({ calculation, saved: true, record: rows[0] });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unexpected error during calculation.' });
    }
  });

  app.get('/api/materials', (_req, res) => {
    res.json({ materials: ROOF_MATERIALS });
  });

  // Optional Flask proxy fallback for additional /api/* routes when configured
  app.all('/api/*', async (req, res) => {
    if (FLASK_API_URL) {
      const handled = await proxyToFlask(req, res);
      if (handled) return;
    }
    const sessionUser = await verifySupabaseSession(req.headers.authorization);
    if (!sessionUser) {
      res.status(401).json({ error: 'Authentication required. Start the Python Flask API or configure Supabase credentials.' });
      return;
    }
    res.status(501).json({
      error: 'Configure FLASK_API_URL to route protected profile/history/reminder endpoints through Flask, or use Supabase direct client queries.',
    });
  });

  const server = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname === '/api/live-voice') {
        liveWss.handleUpgrade(request, socket, head, (ws) => {
          liveWss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore invalid upgrade URL
    }
  });

  liveWss.on('connection', async (clientWs) => {
    const ai = getGeminiClient();
    if (!ai) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on the server.' }));
        clientWs.close();
      }
      return;
    }

    let closedByClient = false;
    let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;

    clientWs.on('close', () => {
      closedByClient = true;
      try {
        session?.close();
      } catch {
        // Ignore cleanup error
      }
    });

    try {
      session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            'You are Rainwise, a clear and practical rainwater harvesting advisor. Help users understand rooftop catchment sizing, surface runoff coefficients (metal 0.90, slate 0.85, clay tile 0.75, concrete 0.65, asphalt 0.60, green roof 0.40), first-flush diverters, cistern sizing, filtration, and recurring maintenance. Respond naturally in the user language (English, Kannada, or Hindi). Keep answers concise and conversational.',
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ ready: true }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err: unknown) => {
            const rawMsg =
              err instanceof Error
                ? err.message
                : typeof err === 'object' && err !== null && 'message' in err
                  ? String((err as { message: unknown }).message)
                  : 'Gemini Live API encountered a session error.';
            const msg = /429|quota|resource_exhausted/i.test(rawMsg)
              ? 'Live voice quota or rate limit was reached for GEMINI_API_KEY. Please retry shortly or check your Gemini API plan.'
              : rawMsg;
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ error: msg }));
            }
          },
          onclose: () => {
            if (!closedByClient && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });

      clientWs.on('message', (rawData) => {
        if (!session) return;
        try {
          const parsed = JSON.parse(rawData.toString()) as { audio?: string; text?: string };
          if (parsed.audio) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (parsed.text && parsed.text.trim()) {
            session.sendRealtimeInput({
              text: parsed.text.trim(),
            });
          }
        } catch {
          // Ignore invalid client frames
        }
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Unable to connect to Gemini Live API.';
      const friendlyMsg = /429|quota|resource_exhausted/i.test(rawMsg)
        ? 'Live voice quota or rate limit was reached for GEMINI_API_KEY. Please retry shortly or check your Gemini API plan.'
        : rawMsg;
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: friendlyMsg }));
        clientWs.close();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Rainwise server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
