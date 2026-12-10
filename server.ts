import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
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

let cachedTtsClient: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedTtsClient) {
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsClient;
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
  app.use(express.json({ limit: '6mb' }));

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

  async function reverseGeocodeCoords(lat: number, lon: number): Promise<string> {
    try {
      const revUrl = new URL('https://nominatim.openstreetmap.org/reverse');
      revUrl.searchParams.set('format', 'json');
      revUrl.searchParams.set('lat', lat.toFixed(4));
      revUrl.searchParams.set('lon', lon.toFixed(4));
      revUrl.searchParams.set('zoom', '10');
      const revResp = await fetch(revUrl.toString(), {
        headers: { 'User-Agent': 'Rainwise/1.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (revResp.ok) {
        const revData = (await revResp.json()) as {
          address?: {
            city?: string;
            town?: string;
            village?: string;
            county?: string;
            state?: string;
            country?: string;
          };
          name?: string;
        };
        const addr = revData.address;
        if (addr) {
          const locality = addr.city || addr.town || addr.village || addr.county || revData.name;
          const label = [locality, addr.state, addr.country].filter(Boolean).join(', ');
          if (label) return label;
        }
      }
    } catch {
      // Fall back to formatted coordinates
    }
    return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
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
      resolvedLabel = await reverseGeocodeCoords(lat, lon);
    } else {
      try {
        const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
        geoUrl.searchParams.set('name', locationQuery);
        geoUrl.searchParams.set('count', '5');
        geoUrl.searchParams.set('language', 'en');
        geoUrl.searchParams.set('format', 'json');
        const geoResp = await fetch(geoUrl.toString(), { signal: AbortSignal.timeout(3000) });
        if (geoResp.ok) {
          const geoData = (await geoResp.json()) as { results?: Array<Record<string, unknown>> };
          const results = geoData.results || [];
          const queryLower = locationQuery.toLowerCase();
          const matched = results.find(
            (r) =>
              String(r.name || '').toLowerCase().includes(queryLower) ||
              String(r.admin1 || '').toLowerCase().includes(queryLower) ||
              String(r.country || '').toLowerCase().includes(queryLower),
          ) || results[0];
          if (matched && typeof matched.latitude === 'number' && typeof matched.longitude === 'number') {
            lat = Number(matched.latitude);
            lon = Number(matched.longitude);
            resolvedLabel = [matched.name, matched.admin1, matched.country].filter(Boolean).join(', ');
          }
        }
      } catch {
        // Ignore and fallback below
      }

      if (lat === null || lon === null) {
        if (/bangalore|bengaluru/i.test(locationQuery)) {
          lat = 12.9716;
          lon = 77.5946;
          resolvedLabel = 'Bengaluru, Karnataka, India';
        } else if (/hassan/i.test(locationQuery)) {
          lat = 13.0068;
          lon = 76.1004;
          resolvedLabel = 'Hassan, Karnataka, India';
        } else {
          lat = 12.9716;
          lon = 77.5946;
          resolvedLabel = locationQuery;
        }
      }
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
      fetch(forecastUrl.toString(), { signal: AbortSignal.timeout(4000) }).catch(() => null),
      fetch(aqiUrl.toString(), { signal: AbortSignal.timeout(4000) }).catch(() => null),
    ]);

    if (!forecastResp || !forecastResp.ok) throw new Error('Live weather forecast service returned an error.');

    const forecast = (await forecastResp.json()) as {
      current?: { time?: string; temperature_2m?: number; precipitation?: number; weather_code?: number };
      hourly?: { time?: string[]; precipitation_probability?: Array<number | null> };
      daily?: { precipitation_probability_max?: Array<number | null> };
    };

    const aqiData = aqiResp && aqiResp.ok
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

    try {
      const livePayload = await fetchOpenMeteoLiveWeather(location);
      weatherCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload: livePayload });
      res.json(livePayload);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to retrieve live local weather and air quality.';
      res.status(502).json({ error: msg });
    }
  });

  function isPrivateOrLoopbackIp(ip: string): boolean {
    const clean = ip.replace(/^::ffff:/i, '').trim().toLowerCase();
    if (!clean || clean === '::1' || clean === 'localhost') return true;
    if (clean.startsWith('127.') || clean.startsWith('10.') || clean.startsWith('192.168.') || clean.startsWith('169.254.')) {
      return true;
    }
    if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
    const match172 = clean.match(/^172\.(\d+)\./);
    if (match172) {
      const second = Number(match172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  }

  app.get('/api/ip-location', async (req, res) => {
    const forwardedRaw = req.headers['x-forwarded-for'];
    const candidates: string[] = [];
    if (typeof forwardedRaw === 'string') {
      candidates.push(...forwardedRaw.split(',').map((s) => s.trim()));
    } else if (Array.isArray(forwardedRaw)) {
      candidates.push(...forwardedRaw.flatMap((s) => s.split(',').map((p) => p.trim())));
    }
    if (req.socket?.remoteAddress) {
      candidates.push(req.socket.remoteAddress);
    }

    const clientIp = candidates.find((ip) => ip && !isPrivateOrLoopbackIp(ip)) || '';
    if (!clientIp) {
      res.json({ isLocalhost: true });
      return;
    }

    try {
      const geoResp = await fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (geoResp.ok) {
        const data = (await geoResp.json()) as {
          success?: boolean;
          city?: string;
          region?: string;
          country?: string;
          latitude?: number;
          longitude?: number;
        };
        if (data.success !== false && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          const label = [data.city, data.region, data.country].filter(Boolean).join(', ');
          res.json({
            latitude: data.latitude,
            longitude: data.longitude,
            city: data.city || '',
            region: data.region || '',
            country: data.country || '',
            label,
          });
          return;
        }
      }
    } catch {
      // Try backup provider below
    }

    try {
      const backupResp = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(clientIp)}.json`, {
        signal: AbortSignal.timeout(5000),
      });
      if (backupResp.ok) {
        const data = (await backupResp.json()) as {
          city?: string;
          region?: string;
          country?: string;
          latitude?: string;
          longitude?: string;
        };
        const lat = Number(data.latitude);
        const lon = Number(data.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          const label = [data.city, data.region, data.country].filter(Boolean).join(', ');
          res.json({
            latitude: lat,
            longitude: lon,
            city: data.city || '',
            region: data.region || '',
            country: data.country || '',
            label,
          });
          return;
        }
      }
    } catch {
      // Fall through to error
    }

    res.status(502).json({ error: 'Unable to determine approximate location from IP.' });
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

  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }
    const label = await reverseGeocodeCoords(lat, lon);
    const shortName = label.split(',')[0]?.trim() || label;
    res.json({
      id: `gps-${lat.toFixed(3)}-${lon.toFixed(3)}`,
      name: shortName,
      admin1: '',
      country: '',
      display_name: label,
      latitude: lat,
      longitude: lon,
      timezone: 'UTC',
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
    const now = new Date();
    const currentYear = now.getUTCFullYear();

    const periodParam = String(req.query.period || '').trim();
    let startYear: number;
    let endYear: number;

    if (periodParam === '1990-2026' || periodParam === '1990-2025' || req.query.start_year || req.query.end_year) {
      startYear = req.query.start_year ? Number(req.query.start_year) : 1990;
      endYear = req.query.end_year
        ? Number(req.query.end_year)
        : periodParam === '1990-2025'
          ? Math.min(2025, currentYear)
          : currentYear;
    } else if (req.query.year) {
      const yr = Number(req.query.year);
      startYear = yr;
      endYear = yr;
    } else {
      startYear = 1990;
      endYear = currentYear;
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }
    if (
      !Number.isInteger(startYear) ||
      !Number.isInteger(endYear) ||
      startYear < 1950 ||
      endYear > currentYear ||
      startYear > endYear
    ) {
      res.status(400).json({
        error: `Historical range must fall within years 1950–${currentYear}.`,
      });
      return;
    }

    const startDate = `${startYear}-01-01`;
    const yesterdayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
    const maxSafeIso = yesterdayUtc.toISOString().slice(0, 10);
    const rawEndDate = `${endYear}-12-31`;
    const endDate = rawEndDate > maxSafeIso ? maxSafeIso : rawEndDate;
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
      const yearlyTotals = new Map<number, number>();
      const allYears = new Set<string>();
      let validDays = 0;

      for (let i = 0; i < times.length; i++) {
        const val = precip[i];
        if (val === null || val === undefined) continue;
        const [yearStr, monthStr] = times[i].split('-');
        const monthIdx = Number(monthStr) - 1;
        const yearNum = Number(yearStr);
        const amount = Number(val);
        if (monthIdx >= 0 && monthIdx < 12) {
          monthlyTotals[monthIdx] += amount;
          monthYears[monthIdx].add(yearStr);
          allYears.add(yearStr);
          if (Number.isInteger(yearNum)) {
            yearlyTotals.set(yearNum, (yearlyTotals.get(yearNum) || 0) + amount);
          }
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
      const yearlyRainfall = Array.from(yearlyTotals.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([yr, total]) => ({
          year: yr,
          annual_mm: Math.round(total * 10) / 10,
        }));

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
          : `${startDate} to ${endDate} (Observed Year ${endYear})`,
        source: isMultiYear
          ? `Open-Meteo Historical Weather Archive (ERA5 Reanalysis, ${startYear}–${endYear} Average)`
          : 'Open-Meteo Historical Weather Archive (ERA5 Reanalysis)',
        units: 'mm',
        valid_days: validDays,
        monthly_rainfall_mm: monthlyValues,
        annual_rainfall_mm: annualTotal,
        yearly_rainfall_mm: yearlyRainfall,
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
        water_tanker_capacity_l: payload.water_tanker_capacity_l !== undefined ? Number(payload.water_tanker_capacity_l) : undefined,
        household_demand_l_day: Number(payload.household_demand_l_day),
        monthly_rainfall_mm: Array.isArray(payload.monthly_rainfall_mm)
          ? payload.monthly_rainfall_mm.map(Number)
          : undefined,
        annual_rainfall_mm: payload.annual_rainfall_mm !== undefined ? Number(payload.annual_rainfall_mm) : undefined,
        yearly_rainfall_mm: Array.isArray(payload.yearly_rainfall_mm) ? payload.yearly_rainfall_mm : undefined,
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
          estimated_annual_savings: calculation.annual_tanker_loads_saved,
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

  app.post('/api/estimate-roof-dimensions', async (req, res) => {
    const { image, mimeType } = req.body || {};
    if (!image) {
      res.status(400).json({ error: 'Rooftop image data is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const cleanBase64 = String(image).replace(/^data:[^;]+;base64,/i, '').trim();
    const prompt = 'Estimate roof length_m and width_m from this rooftop photo. Return concise JSON.';

    const attempts = [
      {
        model: 'gemini-3.1-flash-lite' as const,
        thinkingLevel: ThinkingLevel.MINIMAL,
        timeoutMs: 25000,
      },
      {
        model: 'gemini-3.1-flash-lite' as const,
        thinkingLevel: ThinkingLevel.MINIMAL,
        timeoutMs: 25000,
      },
      {
        model: 'gemini-4-hydrogen' as const,
        thinkingLevel: ThinkingLevel.LOW,
        timeoutMs: 15000,
      },
    ];

    let primaryRateLimited = false;
    for (let idx = 0; idx < attempts.length; idx++) {
      const attempt = attempts[idx];
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: mimeType || 'image/jpeg',
              },
            },
            prompt,
          ],
          config: {
            abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            maxOutputTokens: 160,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                estimated_length_m: { type: Type.NUMBER, description: 'Estimated roof length in metres' },
                estimated_width_m: { type: Type.NUMBER, description: 'Estimated roof width in metres' },
                explanation: { type: Type.STRING, description: 'One short sentence explaining the estimate' },
              },
              required: ['estimated_length_m', 'estimated_width_m', 'explanation'],
            },
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        if (parsed && typeof parsed.estimated_length_m === 'number' && typeof parsed.estimated_width_m === 'number') {
          res.json({
            estimated_length_m: Math.max(2, Math.min(200, Math.round(Number(parsed.estimated_length_m) * 10) / 10)),
            estimated_width_m: Math.max(2, Math.min(200, Math.round(Number(parsed.estimated_width_m) * 10) / 10)),
            explanation: String(parsed.explanation || 'Estimated from uploaded rooftop photo.'),
          });
          return;
        }
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        if (/429|quota|resource_exhausted/i.test(rawMsg)) {
          if (attempt.model === 'gemini-3.1-flash-lite') {
            primaryRateLimited = true;
            break;
          }
          continue;
        }
        if (idx === 0) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    if (primaryRateLimited) {
      res.status(429).json({ error: 'AI image analysis quota reached temporarily. Please enter roof length and width manually or retry shortly.' });
      return;
    }

    res.status(502).json({ error: 'Unable to estimate dimensions from this image right now. Please retry or enter length and width manually.' });
  });

  app.get('/api/materials', (_req, res) => {
    res.json({ materials: ROOF_MATERIALS });
  });

  app.get(['/rainwise-code.zip', '/api/download-code'], (_req, res) => {
    const zipPath = path.resolve(__dirname, 'public', 'rainwise-code.zip');
    res.download(zipPath, 'rainwise-code.zip');
  });

  // Voice Audio Transcription endpoint (supports English, Kannada, and Hindi speech)
  app.post('/api/voice-transcribe', async (req, res) => {
    const audioBase64 = String(req.body?.audioBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'audio/webm').trim();
    const language = String(req.body?.language || 'en').trim();
    if (!audioBase64) {
      res.status(400).json({ error: 'Audio recording data is required.' });
      return;
    }

    const ai = getGeminiClient();
    const v1BetaAi = getTtsGeminiClient();
    if (!ai || !v1BetaAi) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const cleanMimeType = mimeType.split(';')[0] || 'audio/webm';
    const transcribePrompt = [
      'The speaker may speak in English, Kannada (ಕನ್ನಡ), or Hindi (हिन्दी), or a mix.',
      'Transcribe the spoken words verbatim in the exact language spoken using its native script (Kannada script for Kannada, Devanagari script for Hindi, English alphabet for English).',
      'Do NOT translate the speech into English or any other language.',
      'Return ONLY the exact transcribed text with no quotes or commentary.',
    ].join(' ');

    const attempts = [
      { client: v1BetaAi, model: 'gemini-3.5-transcribe' as const, config: undefined },
      { client: ai, model: 'gemini-3.1-flash-lite' as const, config: undefined },
      { client: ai, model: 'gemini-4-hydrogen' as const, config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } },
    ];

    for (const attempt of attempts) {
      try {
        const response = await attempt.client.models.generateContent({
          model: attempt.model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMimeType,
                  data: audioBase64,
                },
              },
              { text: transcribePrompt },
            ],
          },
          ...(attempt.config ? { config: attempt.config } : {}),
        });
        const transcript = (response.text || '').trim();
        res.json({ transcript });
        return;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Transcription error';
        if (/429|quota|resource_exhausted/i.test(rawMsg)) {
          res.status(429).json({ error: 'Gemini API rate limit reached. Please retry shortly.' });
          return;
        }
      }
    }

    res.status(502).json({ error: 'Unable to transcribe audio right now. Try typing your question below.' });
  });

  // Voice Text-to-Speech endpoint (consistent speech across English, Kannada, and Hindi)
  app.post('/api/voice-tts', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    const rawLang = String(req.body?.language || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const ttsAi = getTtsGeminiClient();
    if (!ttsAi) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const detectedLang = /[\u0C80-\u0CFF]/.test(text)
      ? 'kn'
      : /[\u0900-\u097F]/.test(text)
        ? 'hi'
        : rawLang || 'en';

    const style =
      detectedLang === 'kn'
        ? 'Warm, clear, natural Kannada speaker'
        : detectedLang === 'hi'
          ? 'Warm, clear, natural Hindi speaker'
          : 'Warm, clear, natural English speaker';

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.slice(0, 1200),
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No audio returned from speech synthesizer.' });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'TTS error';
      if (/429|quota|resource_exhausted/i.test(rawMsg)) {
        res.status(429).json({ error: 'TTS rate limit reached.' });
        return;
      }
      res.status(502).json({ error: 'Unable to synthesize speech.' });
    }
  });

  // Single-shot fast Voice Turn endpoint (audio in -> transcript + spoken answer out in one fast Gemini call)
  app.post('/api/voice-turn', async (req, res) => {
    const audioBase64 = String(req.body?.audioBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'audio/webm').trim();
    const uiLanguage = String(req.body?.language || 'en').trim();
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!audioBase64) {
      res.status(400).json({ error: 'Audio recording data is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const cleanMimeType = mimeType.split(';')[0] || 'audio/webm';
    const systemInstruction = [
      'You are the Rainwise Voice Assistant for rooftop rainwater harvesting.',
      'Help with catchment sizing, runoff coefficients (Metal 0.90, Slate 0.85, Clay Tile 0.80, Concrete 0.75, Asphalt Shingle 0.70, Green Roof 0.40), first-flush diverters, tanks, maintenance, and Rainwise pages.',
      'STEP 1: Listen carefully to the user audio (which may be in English, Kannada, or Hindi). Transcribe what the user said verbatim in its native script (Kannada script for Kannada, Devanagari for Hindi, Latin for English). If there is no clear speech or only silence/noise, set transcript to "" and reply to "".',
      'STEP 2: Reply strictly in the SAME language the user spoke (Kannada -> Kannada script, Hindi -> Devanagari script, English -> English). Only fall back to UI language "' + uiLanguage + '" if ambiguous.',
      'Keep the spoken reply crisp and helpful (1 to 3 short spoken sentences, no markdown symbols).',
    ].join('\n');

    const historyTurns = rawHistory
      .filter(
        (entry: unknown): entry is { role?: string; text?: string } =>
          Boolean(entry && typeof entry === 'object' && typeof (entry as { text?: unknown }).text === 'string'),
      )
      .slice(-8)
      .map((entry: { role?: string; text?: string }) => ({
        role: entry.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: String(entry.text || '').trim() }],
      }))
      .filter((t: { role: 'model' | 'user'; parts: Array<{ text: string }> }) => t.parts[0].text.length > 0);

    const contents = [
      ...historyTurns,
      {
        role: 'user' as const,
        parts: [
          {
            inlineData: {
              mimeType: cleanMimeType,
              data: audioBase64,
            },
          },
          { text: 'Transcribe this audio and respond concisely in the same language.' },
        ],
      },
    ];

    const attempts = [
      { model: 'gemini-3.1-flash-lite' as const, thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 22000 },
      { model: 'gemini-3.1-flash-lite' as const, thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 22000 },
      { model: 'gemini-4-hydrogen' as const, thinkingLevel: ThinkingLevel.LOW, timeoutMs: 14000 },
    ];

    let primaryRateLimited = false;
    for (let idx = 0; idx < attempts.length; idx++) {
      const attempt = attempts[idx];
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents,
          config: {
            abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            maxOutputTokens: 220,
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                transcript: { type: Type.STRING, description: 'Exact user speech transcript in native script, or empty if silent' },
                reply: { type: Type.STRING, description: 'Concise spoken reply in the same language, no markdown' },
                replyLanguage: { type: Type.STRING, description: 'en, kn, or hi' },
              },
              required: ['transcript', 'reply', 'replyLanguage'],
            },
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          },
        });

        const parsed = JSON.parse((response.text || '{}').trim()) as {
          transcript?: string;
          reply?: string;
          replyLanguage?: string;
        };
        const transcript = String(parsed.transcript || '').trim();
        const reply = String(parsed.reply || '')
          .replace(/\*\*/g, '')
          .replace(/^#+\s+/gm, '')
          .trim();

        const replyLanguage = /[\u0C80-\u0CFF]/.test(reply)
          ? 'kn'
          : /[\u0900-\u097F]/.test(reply)
            ? 'hi'
            : parsed.replyLanguage === 'kn' || parsed.replyLanguage === 'hi'
              ? parsed.replyLanguage
              : 'en';

        res.json({ transcript, reply, replyLanguage });
        return;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Voice turn error';
        if (/429|quota|resource_exhausted/i.test(rawMsg)) {
          if (attempt.model === 'gemini-3.1-flash-lite') {
            primaryRateLimited = true;
            break;
          }
          continue;
        }
        if (idx === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }

    if (primaryRateLimited) {
      res.status(429).json({ error: 'Gemini API rate limit reached. Please retry shortly.' });
      return;
    }

    res.status(502).json({ error: 'Unable to process voice right now. Try typing your question below.' });
  });

  // Multi-turn Voice Chat API endpoint using Gemini model
  app.post('/api/voice-chat', async (req, res) => {
    const prompt = String(req.body?.prompt || '').trim();
    const uiLanguage = String(req.body?.language || 'en').trim();
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const hasKannadaScript = /[\u0C80-\u0CFF]/.test(prompt);
    const hasHindiScript = /[\u0900-\u097F]/.test(prompt);

    const languageRule = hasKannadaScript
      ? 'LANGUAGE RULE (STRICT): The user asked in Kannada. You MUST reply strictly in clear, natural Kannada (ಕನ್ನಡ script). Do NOT reply in English.'
      : hasHindiScript
        ? 'LANGUAGE RULE (STRICT): The user asked in Hindi. You MUST reply strictly in clear, natural Hindi (हिन्दी / Devanagari script). Do NOT reply in English.'
        : [
            'LANGUAGE RULE (STRICT): Automatically match the language the user actually used in their latest message, regardless of the UI setting.',
            '- If the user spoke or wrote in Kannada (including Kannada written in English letters like "namaskara", "nanage", "eshtu", "yava tank", "neeru"), reply strictly in clear, natural Kannada (ಕನ್ನಡ script).',
            '- If the user spoke or wrote in Hindi (including Hindi written in English letters like "namaste", "mujhe", "kitna", "kaun sa", "paani", "chahiye"), reply strictly in clear, natural Hindi (हिन्दी / Devanagari script).',
            '- If the user spoke or wrote in English, reply strictly in clear, natural English.',
            `- Only if the message is purely numbers or ambiguous, default to UI language "${uiLanguage}" (en=English, kn=Kannada, hi=Hindi).`,
          ].join('\n');

    const systemInstruction = [
      'You are the Rainwise Voice Assistant, a helpful, practical rainwater harvesting advisor built into the Rainwise web application.',
      'Help users with rooftop rainwater catchment sizing, surface runoff coefficients (Metal 0.90, Slate 0.85, Clay Tile 0.80, Concrete 0.75, Asphalt Shingle 0.70, Green Roof 0.40), first-flush diverters, filtration, maintenance schedules, and how to use Rainwise pages:',
      '- Overview page: 3D catchment walkthrough, live local rainfall probability and AQI check, and harvesting methods.',
      '- Calculator page: 1990-2026 Open-Meteo ERA5 historical rainfall lookup (including all years up to 2026 or manual monthly entry), current GPS location lookup, roof length/width input or AI roof photo dimension estimation, water tanker capacity input, household demand, and best occupying tank suggestion with PDF report download.',
      '- Maintenance page: Recurring tasks for gutters, leaf guards, first-flush diverters, filters, and storage tanks.',
      '- Profile page: Saved calculation history and website theme settings.',
      languageRule,
      'Maintain natural multi-turn conversation continuity using prior messages when users ask follow-up questions.',
      'Keep answers concise (2 to 3 clear spoken sentences unless the user asks for step-by-step detail). Do NOT use markdown formatting like asterisks (**), hash headers (#), or bullet symbols so your reply sounds completely natural when read aloud.',
    ].join('\n');

    const historyTurns = rawHistory
      .filter(
        (entry: unknown): entry is { role?: string; text?: string } =>
          Boolean(entry && typeof entry === 'object' && typeof (entry as { text?: unknown }).text === 'string'),
      )
      .slice(-10)
      .map((entry: { role?: string; text?: string }) => ({
        role: entry.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: String(entry.text || '').trim() }],
      }))
      .filter((t: { role: 'model' | 'user'; parts: Array<{ text: string }> }) => t.parts[0].text.length > 0);

    const contents = [
      ...historyTurns,
      { role: 'user' as const, parts: [{ text: prompt }] },
    ];

    const attempts = [
      { model: 'gemini-3.1-flash-lite' as const, thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 22000 },
      { model: 'gemini-3.1-flash-lite' as const, thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 22000 },
      { model: 'gemini-4-hydrogen' as const, thinkingLevel: ThinkingLevel.LOW, timeoutMs: 14000 },
    ];

    let primaryRateLimited = false;
    for (let attemptIdx = 0; attemptIdx < attempts.length; attemptIdx++) {
      const attempt = attempts[attemptIdx];
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents,
          config: {
            abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            maxOutputTokens: 240,
            systemInstruction,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          },
        });
        const reply = (response.text || '')
          .replace(/\*\*/g, '')
          .replace(/^#+\s+/gm, '')
          .trim();
        if (reply) {
          const replyLanguage = /[\u0C80-\u0CFF]/.test(reply)
            ? 'kn'
            : /[\u0900-\u097F]/.test(reply)
              ? 'hi'
              : 'en';
          res.json({ reply, replyLanguage });
          return;
        }
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Gemini API error';
        if (/429|quota|resource_exhausted/i.test(rawMsg)) {
          if (attempt.model === 'gemini-3.1-flash-lite') {
            primaryRateLimited = true;
            break;
          }
          continue;
        }
        if (attemptIdx === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }

    if (primaryRateLimited) {
      res.status(429).json({ error: 'Gemini API rate limit or quota reached. Please retry shortly.' });
      return;
    }

    res.status(502).json({ error: 'Unable to generate assistant response at the moment.' });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rainwise server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
