import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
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

  app.get('/api/local-weather', async (req, res) => {
    const location = String(req.query.location || '').trim();
    if (location.length < 2 || location.length > 120) {
      res.status(400).json({ error: 'Location query must be between 2 and 120 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Live weather search grounding requires GEMINI_API_KEY to be configured on the server.',
      });
      return;
    }

    try {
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

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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
        } else {
          parsed = {
            resolvedLocation: location,
            rainfallProbabilityPct: null,
            precipitationSummary: rawText || 'Live weather summary retrieved.',
            temperatureSummary: '',
            aqiValue: null,
            aqiCategory: 'Unknown',
            airQualitySummary: 'See grounded sources below for detailed local air quality readings.',
            harvestingGuidance: 'Ensure leaf screens and first-flush diverters are clear ahead of rainfall.',
          };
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

      res.json({
        location: String(parsed.resolvedLocation || location),
        rainfallProbabilityPct:
          typeof parsed.rainfallProbabilityPct === 'number' ? parsed.rainfallProbabilityPct : null,
        precipitationSummary: String(parsed.precipitationSummary || ''),
        temperatureSummary: String(parsed.temperatureSummary || ''),
        aqiValue: typeof parsed.aqiValue === 'number' ? parsed.aqiValue : null,
        aqiCategory: String(parsed.aqiCategory || 'Unknown'),
        airQualitySummary: String(parsed.airQualitySummary || ''),
        harvestingGuidance: String(parsed.harvestingGuidance || ''),
        sources,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : 'Unable to fetch grounded weather data.';
      let friendlyMessage = rawMessage;
      let statusCode = 502;
      try {
        const parsedErr = JSON.parse(rawMessage) as { error?: { code?: number; message?: string; status?: string } };
        if (parsedErr?.error?.message) {
          friendlyMessage = parsedErr.error.message;
        }
        if (parsedErr?.error?.code === 429 || parsedErr?.error?.status === 'RESOURCE_EXHAUSTED') {
          statusCode = 429;
          friendlyMessage =
            'Live search grounding quota or rate limit was reached for GEMINI_API_KEY. Please retry shortly or check your Gemini API plan.';
        }
      } catch {
        if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('"code":429')) {
          statusCode = 429;
          friendlyMessage =
            'Live search grounding quota or rate limit was reached for GEMINI_API_KEY. Please retry shortly or check your Gemini API plan.';
        }
      }
      res.status(statusCode).json({ error: friendlyMessage });
    }
  });

  // Optional proxy to standalone Python Flask server when FLASK_API_URL is set
  app.use('/api', async (req, res, next) => {
    if (FLASK_API_URL) {
      const handled = await proxyToFlask(req, res);
      if (handled) return;
    }
    next();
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
    const year = req.query.year ? Number(req.query.year) : currentYear - 1;

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }
    if (!Number.isInteger(year) || year < 1950 || year >= currentYear) {
      res.status(400).json({ error: `Historical year must be between 1950 and ${currentYear - 1} (completed calendar years only).` });
      return;
    }

    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    try {
      const url = new URL('https://archive-api.open-meteo.com/v1/archive');
      url.searchParams.set('latitude', lat.toFixed(4));
      url.searchParams.set('longitude', lon.toFixed(4));
      url.searchParams.set('start_date', startDate);
      url.searchParams.set('end_date', endDate);
      url.searchParams.set('daily', 'precipitation_sum');
      url.searchParams.set('timezone', 'UTC');

      const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(12000) });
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
      let validDays = 0;
      for (let i = 0; i < times.length; i++) {
        const val = precip[i];
        if (val === null || val === undefined) continue;
        const monthIdx = Number(times[i].split('-')[1]) - 1;
        if (monthIdx >= 0 && monthIdx < 12) {
          monthlyTotals[monthIdx] += Number(val);
          validDays++;
        }
      }

      if (validDays === 0) {
        res.status(502).json({ error: 'No historical precipitation observations available for this coordinate.' });
        return;
      }

      const monthlyRounded = monthlyTotals.map((v) => Math.round(v * 10) / 10);
      const annualTotal = Math.round(monthlyRounded.reduce((acc, v) => acc + v, 0) * 10) / 10;

      res.json({
        latitude: data.latitude ?? lat,
        longitude: data.longitude ?? lon,
        year,
        start_date: startDate,
        end_date: endDate,
        period_label: `${startDate} to ${endDate} (Observed Calendar Year ${year})`,
        source: 'Open-Meteo Historical Weather Archive (ERA5 Reanalysis)',
        units: 'mm',
        valid_days: validDays,
        monthly_rainfall_mm: monthlyRounded,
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

  // Protected Supabase pass-through routes when running without separate Flask process
  app.all('/api/*', async (req, res) => {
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
