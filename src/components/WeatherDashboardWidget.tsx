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
import {
  detectCurrentLocationPlace,
  getSavedActivePlace,
  saveActivePlace,
  searchLocations,
} from '../lib/apiClient';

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
      border: 'border-[var(--rw-ok-border)]',
      bg: 'bg-[var(--rw-ok-bg)]',
      text: 'text-[var(--rw-ok-text)]',
      icon: 'good' as const,
    };
  }
  if (norm.includes('moderate') || (aqi !== null && aqi <= 100)) {
    return {
      border: 'border-[var(--rw-warn-border)]',
      bg: 'bg-[var(--rw-warn-bg)]',
      text: 'text-[var(--rw-warn-text)]',
      icon: 'warn' as const,
    };
  }
  if (norm.includes('unhealthy') || norm.includes('hazardous') || (aqi !== null && aqi > 100)) {
    return {
      border: 'border-[var(--rw-err-border)]',
      bg: 'bg-[var(--rw-err-bg)]',
      text: 'text-[var(--rw-err-text)]',
      icon: 'warn' as const,
    };
  }
  return {
    border: 'border-[var(--rw-border-strong)]',
    bg: 'bg-[var(--rw-surface-sub)]',
    text: 'text-[var(--rw-text-body)]',
    icon: 'neutral' as const,
  };
}

export function WeatherDashboardWidget() {
  const { t } = useLanguage();
  const initialPlace = getSavedActivePlace();
  const [locationInput, setLocationInput] = useState(initialPlace?.display_name || 'Portland, Oregon');
  const [weather, setWeather] = useState<LocalWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [geoLoading, setGeoLoading] = useState(false);
  const [ipFallbackUsed, setIpFallbackUsed] = useState(false);

  const fetchLocalWeather = useCallback(async (query: string, syncInputWithResolved = false, persistChoice = false) => {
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
      const rawText = await resp.text();
      let body: Partial<LocalWeatherData> & { error?: string } = {};
      try {
        body = JSON.parse(rawText) as typeof body;
      } catch {
        throw new Error('Weather service returned an invalid response. Please click Retry.');
      }
      if (!resp.ok) {
        throw new Error(body.error || `Weather lookup failed (${resp.status}).`);
      }
      if (!body.location) {
        throw new Error('Live weather data was incomplete. Please click Retry.');
      }
      const resolved: LocalWeatherData = {
        location: body.location,
        rainfallProbabilityPct:
          typeof body.rainfallProbabilityPct === 'number' ? body.rainfallProbabilityPct : null,
        precipitationSummary: body.precipitationSummary || '',
        temperatureSummary: body.temperatureSummary || '',
        aqiValue: typeof body.aqiValue === 'number' ? body.aqiValue : null,
        aqiCategory: body.aqiCategory || 'Unknown',
        airQualitySummary: body.airQualitySummary || '',
        harvestingGuidance: body.harvestingGuidance || '',
        providerLabel: body.providerLabel,
        sources: Array.isArray(body.sources) ? body.sources : [],
        fetchedAt: body.fetchedAt || new Date().toISOString(),
      };
      setWeather(resolved);
      if (syncInputWithResolved && resolved.location) {
        setLocationInput(resolved.location);
      }
      if (persistChoice && resolved.location) {
        void searchLocations(trimmed)
          .then((places) => {
            if (places[0]) saveActivePlace(places[0]);
          })
          .catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live weather and air quality.');
    } finally {
      setLoading(false);
    }
  }, [t.weather.minCharsError]);

  useEffect(() => {
    fetchLocalWeather(initialPlace?.display_name || 'Portland, Oregon');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIpFallbackUsed(false);
    fetchLocalWeather(locationInput, false, true);
  };

  const handleUseMyLocation = async () => {
    setGeoLoading(true);
    setError('');
    setIpFallbackUsed(false);

    try {
      const { place, approximate } = await detectCurrentLocationPlace();
      setIpFallbackUsed(approximate);
      setLocationInput(place.display_name);
      if (!approximate) {
        saveActivePlace(place);
      }
      setGeoLoading(false);
      await fetchLocalWeather(`${place.latitude.toFixed(4)}, ${place.longitude.toFixed(4)}`, true);
    } catch {
      setGeoLoading(false);
      setError(t.weather.geoFailed);
    }
  };

  const aqiTone = getAqiTone(weather?.aqiCategory || '', weather?.aqiValue ?? null);
  const rainPct = weather?.rainfallProbabilityPct;

  return (
    <section
      aria-label={t.weather.title}
      className="border-b border-[var(--rw-border)] bg-[var(--rw-surface)]"
    >
      <div className="mx-auto max-w-[1240px] px-5 py-8 sm:px-8 space-y-6">
        {/* Header & Location Search */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[var(--rw-text)]">
              {t.weather.title}
            </h2>
            {weather && !loading && !error ? (
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--rw-text-muted)]">
                <span className="font-medium text-[var(--rw-text)]">{weather.location}</span>
                {weather.temperatureSummary && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-[var(--rw-text-body)]">{weather.temperatureSummary}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {t.weather.updated}{' '}
                  {new Date(weather.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <button
                  type="button"
                  onClick={() => fetchLocalWeather(locationInput)}
                  className="inline-flex items-center gap-1 text-[var(--rw-accent-soft)] hover:underline ml-1"
                >
                  <RefreshCw className="h-3 w-3" />
                  {t.common.refresh}
                </button>
              </div>
            ) : (
              <p className="text-xs text-[var(--rw-text-muted)]">{t.weather.subtitle}</p>
            )}
            {ipFallbackUsed && !loading && !error && (
              <div className="rounded-lg border border-[var(--rw-warn-border)] bg-[var(--rw-warn-bg)] px-3 py-2 text-[11px] text-[var(--rw-warn-text)] space-y-1">
                <p>
                  {t.calculator.ipLocationNote}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('weather-location-input') as HTMLInputElement | null;
                      el?.focus();
                      el?.select();
                    }}
                    className="font-semibold underline underline-offset-2"
                  >
                    {t.weather.check}
                  </button>
                  {typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline underline-offset-2"
                    >
                      Open in New Tab for Exact GPS
                    </a>
                  )}
                </div>
              </div>
            )}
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
              className="w-52 sm:w-60 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-xs text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={geoLoading || loading}
              title={t.weather.myLocation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3 py-2 text-xs font-medium text-[var(--rw-text)] hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap disabled:opacity-60"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[var(--rw-accent-soft)]" />
              {geoLoading ? t.weather.locating : t.weather.myLocation}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--rw-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" />
              {loading ? t.weather.checking : t.weather.check}
            </button>
          </form>
        </div>

        {/* Loading / Error / Data States */}
        {loading ? (
          <div className="grid gap-6 md:grid-cols-3 border-t border-[var(--rw-border)] pt-5">
            <div className="h-20 rounded-lg bg-[var(--rw-skeleton)]" />
            <div className="h-20 rounded-lg bg-[var(--rw-skeleton)]" />
            <div className="h-20 rounded-lg bg-[var(--rw-skeleton)]" />
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] p-4 text-xs text-[var(--rw-err-text)]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => fetchLocalWeather(locationInput)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rw-err-border)] bg-[var(--rw-surface)] px-3 py-1.5 font-semibold text-[var(--rw-err-text)] hover:opacity-90"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.common.retry}
            </button>
          </div>
        ) : weather ? (
          <div className="space-y-4">
            <div className="grid gap-6 md:grid-cols-3 border-t border-[var(--rw-border)] pt-5 md:divide-x md:divide-[var(--rw-border)]">
              {/* Rainfall Probability */}
              <div className="space-y-2 md:pr-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rw-accent-soft)]">
                    <CloudRain className="h-4 w-4" />
                    {t.weather.rainfallProb}
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-[var(--rw-text)]">
                    {typeof rainPct === 'number' ? `${rainPct}%` : '—'}
                  </span>
                </div>
                {typeof rainPct === 'number' && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rw-track)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, Math.min(100, rainPct))}%`,
                        background: 'linear-gradient(90deg, var(--rw-accent), var(--rw-secondary))',
                      }}
                    />
                  </div>
                )}
                <p className="text-xs leading-relaxed text-[var(--rw-text-muted)]">
                  {weather.precipitationSummary || t.weather.noPrecipSummary}
                </p>
              </div>

              {/* Air Quality */}
              <div className="space-y-2 md:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rw-secondary-soft)]">
                    <Wind className="h-4 w-4" />
                    {t.weather.airQuality}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium ${aqiTone.border} ${aqiTone.bg} ${aqiTone.text}`}
                    >
                      {aqiTone.icon === 'good' ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : aqiTone.icon === 'warn' ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      <span>{weather.aqiCategory}</span>
                    </span>
                    <span className="font-mono-tabular text-2xl font-bold text-[var(--rw-text)]">
                      {weather.aqiValue !== null ? weather.aqiValue : '—'}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[var(--rw-text-muted)]">
                  {weather.airQualitySummary || t.weather.noAqiNotes}
                </p>
              </div>

              {/* Catchment Readiness Advisory */}
              <div className="space-y-1.5 md:pl-6">
                <p className="text-xs font-medium text-[var(--rw-text)]">{t.weather.catchmentReadiness}</p>
                <p className="text-xs leading-relaxed text-[var(--rw-text-muted)]">
                  {weather.harvestingGuidance}
                </p>
              </div>
            </div>

            {Array.isArray(weather.sources) && weather.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[var(--rw-text-muted)]">
                <span>{t.weather.sources}</span>
                {weather.sources.map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--rw-text-muted)] hover:text-[var(--rw-accent-soft)] underline underline-offset-2 max-w-[220px] truncate"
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
