import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  ExternalLink,
  LocateFixed,
  RefreshCw,
  Search,
  Wind,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface GroundedSource {
  title: string;
  uri: string;
}

interface LocalWeatherData {
  location: string;
  rainfallProbabilityPct: number | null;
  precipitationSummary: string;
  temperatureSummary: string;
  aqiValue: number | null;
  aqiCategory: string;
  airQualitySummary: string;
  harvestingGuidance: string;
  providerLabel?: string;
  sources: GroundedSource[];
  fetchedAt: string;
}

function getAqiTone(category: string, aqi: number | null) {
  const norm = category.toLowerCase();
  if (norm.includes('good') || (aqi !== null && aqi <= 50)) {
    return {
      border: 'border-emerald-500/40',
      bg: 'bg-emerald-950/30',
      text: 'text-emerald-300',
      icon: 'good' as const,
    };
  }
  if (norm.includes('moderate') || (aqi !== null && aqi <= 100)) {
    return {
      border: 'border-amber-500/40',
      bg: 'bg-amber-950/30',
      text: 'text-amber-200',
      icon: 'warn' as const,
    };
  }
  if (norm.includes('unhealthy') || norm.includes('hazardous') || (aqi !== null && aqi > 100)) {
    return {
      border: 'border-rose-500/45',
      bg: 'bg-rose-950/35',
      text: 'text-rose-200',
      icon: 'warn' as const,
    };
  }
  return {
    border: 'border-slate-700',
    bg: 'bg-slate-900/50',
    text: 'text-slate-300',
    icon: 'neutral' as const,
  };
}

export function WeatherDashboardWidget() {
  const { t } = useLanguage();
  const [locationInput, setLocationInput] = useState('Portland, Oregon');
  const [weather, setWeather] = useState<LocalWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [geoLoading, setGeoLoading] = useState(false);

  const fetchLocalWeather = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError(t.weather.minCharsError);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const resp = await fetch(`/api/local-weather?location=${encodeURIComponent(trimmed)}`);
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error((body as { error?: string }).error || `Weather lookup failed (${resp.status}).`);
      }
      setWeather(body as LocalWeatherData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live weather and air quality.');
    } finally {
      setLoading(false);
    }
  }, [t.weather.minCharsError]);

  useEffect(() => {
    fetchLocalWeather('Portland, Oregon');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLocalWeather(locationInput);
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError(t.weather.geoUnsupported);
      return;
    }
    setGeoLoading(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coordsQuery = `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`;
        setLocationInput(coordsQuery);
        setGeoLoading(false);
        fetchLocalWeather(coordsQuery);
      },
      () => {
        setGeoLoading(false);
        setError(t.weather.geoFailed);
      },
      { timeout: 8000 },
    );
  };

  const aqiTone = getAqiTone(weather?.aqiCategory || '', weather?.aqiValue ?? null);
  const rainPct = weather?.rainfallProbabilityPct;

  return (
    <section
      aria-label={t.weather.title}
      className="mx-auto max-w-[1240px] px-5 pt-10 sm:px-8"
    >
      <div className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-5 sm:p-6 space-y-5">
        {/* Header & Location Search */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-800/80 pb-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-slate-50">
              {t.weather.title}
            </h2>
            <p className="text-xs text-slate-400">
              {t.weather.subtitle}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="weather-location-input">
              {t.weather.title}
            </label>
            <input
              id="weather-location-input"
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder={t.weather.placeholder}
              className="w-56 sm:w-64 rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={geoLoading || loading}
              title={t.weather.myLocation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap disabled:opacity-60"
            >
              <LocateFixed className="h-3.5 w-3.5 text-cyan-300" />
              {geoLoading ? t.weather.locating : t.weather.myLocation}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" />
              {loading ? t.weather.checking : t.weather.check}
            </button>
          </form>
        </div>

        {/* Loading / Error / Data States */}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            <div className="h-32 rounded-lg bg-slate-800/50" />
            <div className="h-32 rounded-lg bg-slate-800/50" />
            <div className="h-32 rounded-lg bg-slate-800/50" />
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => fetchLocalWeather(locationInput)}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/40 bg-rose-950/60 px-3 py-1.5 font-semibold text-rose-100 hover:bg-rose-900/60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.common.retry}
            </button>
          </div>
        ) : weather ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="font-semibold text-slate-100">{weather.location}</span>
                {weather.temperatureSummary && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-slate-200">{weather.temperatureSummary}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {t.weather.updated}{' '}
                  {new Date(weather.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                {weather.providerLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400">{weather.providerLabel}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => fetchLocalWeather(locationInput)}
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
              >
                <RefreshCw className="h-3 w-3" />
                {t.common.refresh}
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {/* Rainfall Probability Card */}
              <div className="rounded-lg border border-slate-800 bg-[#091124] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
                    <CloudRain className="h-4 w-4" />
                    {t.weather.rainfallProb}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-slate-50">
                    {typeof rainPct === 'number' ? `${rainPct}%` : '—'}
                  </span>
                </div>
                {typeof rainPct === 'number' && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-violet-500"
                      style={{ width: `${Math.max(4, Math.min(100, rainPct))}%` }}
                    />
                  </div>
                )}
                <p className="text-xs leading-relaxed text-slate-300">
                  {weather.precipitationSummary || t.weather.noPrecipSummary}
                </p>
              </div>

              {/* Air Quality Card */}
              <div className="rounded-lg border border-slate-800 bg-[#091124] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300">
                    <Wind className="h-4 w-4" />
                    {t.weather.airQuality}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-slate-50">
                    {weather.aqiValue !== null ? weather.aqiValue : '—'}
                  </span>
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${aqiTone.border} ${aqiTone.bg} ${aqiTone.text}`}
                >
                  {aqiTone.icon === 'good' ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : aqiTone.icon === 'warn' ? (
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  ) : null}
                  <span>{weather.aqiCategory}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {weather.airQualitySummary || t.weather.noAqiNotes}
                </p>
              </div>

              {/* Catchment Readiness Advisory Card */}
              <div className="rounded-lg border border-slate-800 bg-[#091124] p-4 space-y-2">
                <p className="text-xs font-medium text-slate-200">{t.weather.catchmentReadiness}</p>
                <p className="text-xs leading-relaxed text-slate-300">
                  {weather.harvestingGuidance}
                </p>
              </div>
            </div>

            {/* Grounded Sources Attribution */}
            {weather.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-800/70 pt-3 text-[11px] text-slate-400">
                <span className="font-medium text-slate-300">{t.weather.sources}</span>
                {weather.sources.map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300/90 hover:text-cyan-200 underline underline-offset-2 max-w-[220px] truncate"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
