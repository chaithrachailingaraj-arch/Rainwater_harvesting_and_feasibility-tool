import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Edit3,
  FileText,
  LocateFixed,
  MapPin,
  RefreshCw,
  Save,
  Search,
  Truck,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  detectCurrentLocationPlace,
  getSavedActivePlace,
  lookupHistoricalRainfall,
  runCalculation,
  saveActivePlace,
  saveCalculationToSupabase,
  searchLocations,
  type GeocodedPlace,
  type RainfallPeriodSelection,
} from '../lib/apiClient';
import { downloadCalculationPdf } from '../lib/pdfReport';
import {
  MONTH_NAMES,
  ROOF_MATERIALS,
  type CalculationResult,
  type RoofMaterialKey,
  type YearlyRainfallPoint,
} from '../lib/rainwiseMath';
import { RainwiseScene } from './three/RainwiseScene';
import { ResultsCharts } from './ResultsCharts';
import { CostEstimator } from './CostEstimator';

interface CalculatorWorkspaceProps {
  initialCalculation?: CalculationResult | null;
  defaultHouseholdSize?: number;
  defaultLocation?: string;
  onSaved?: () => void;
  allowSave?: boolean;
}

const DEFAULT_MONTHLY_RAIN = [98, 76, 72, 54, 48, 32, 18, 22, 41, 78, 114, 121];

export function CalculatorWorkspace({
  initialCalculation = null,
  defaultHouseholdSize = 3,
  defaultLocation = '',
  onSaved,
  allowSave = true,
}: CalculatorWorkspaceProps) {
  const { user, isConfigured } = useAuth();
  const { t } = useLanguage();
  const maxYear = Math.max(2026, new Date().getUTCFullYear());
  const availableYears = useMemo(
    () => Array.from({ length: maxYear - 1990 + 1 }, (_, i) => maxYear - i),
    [maxYear],
  );

  const savedPlaceOnBoot = useMemo(
    () => (initialCalculation ? null : getSavedActivePlace()),
    [initialCalculation],
  );

  // Location & Historical Rainfall Lookup State
  const [locationQuery, setLocationQuery] = useState(
    initialCalculation?.location_name || savedPlaceOnBoot?.display_name || defaultLocation || 'Portland, Oregon',
  );
  const [matchedPlaces, setMatchedPlaces] = useState<GeocodedPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<GeocodedPlace | null>(savedPlaceOnBoot);
  const [historicalPeriod, setHistoricalPeriod] = useState<RainfallPeriodSelection>('1990-2026');
  const [lookupState, setLookupState] = useState<'idle' | 'searching' | 'fetching_rain' | 'ready' | 'error'>('idle');
  const [lookupError, setLookupError] = useState<string>('');
  const [geoLoading, setGeoLoading] = useState(false);
  const [ipFallbackUsed, setIpFallbackUsed] = useState(false);

  // Rainfall Source & Data
  const [rainfallSource, setRainfallSource] = useState(
    initialCalculation?.rainfall_source || 'Manual baseline distribution (lookup ready)',
  );
  const [rainfallPeriod, setRainfallPeriod] = useState(
    initialCalculation?.rainfall_period || 'User-editable 12-month profile',
  );
  const [isManualRainfall, setIsManualRainfall] = useState(
    initialCalculation?.is_manual_rainfall ?? true,
  );
  const [manualEditOpen, setManualEditOpen] = useState(false);
  const [monthlyRainfall, setMonthlyRainfall] = useState<number[]>(
    initialCalculation?.monthly_rainfall_mm || DEFAULT_MONTHLY_RAIN,
  );
  const [yearlyRainfall, setYearlyRainfall] = useState<YearlyRainfallPoint[] | undefined>(undefined);

  // Roof & Demand Inputs
  const [roofLength, setRoofLength] = useState<number>(initialCalculation?.roof_length_m ?? 12);
  const [roofWidth, setRoofWidth] = useState<number>(initialCalculation?.roof_width_m ?? 9);
  const [roofMaterial, setRoofMaterial] = useState<RoofMaterialKey>(
    (initialCalculation?.roof_material as RoofMaterialKey) || 'metal_sheet',
  );
  const [waterTankerCapacity, setWaterTankerCapacity] = useState<number>(
    initialCalculation?.water_tanker_capacity_l ?? 5000,
  );
  const [householdDemand, setHouseholdDemand] = useState<number>(
    initialCalculation?.household_demand_l_day ?? defaultHouseholdSize * 110,
  );

  // Result & Action States
  const [result, setResult] = useState<CalculationResult | null>(initialCalculation);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcError, setCalcError] = useState('');
  const [offlineNote, setOfflineNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saved' | 'error'>('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [downloadedPdf, setDownloadedPdf] = useState(false);
  const [uploadingRoofImg, setUploadingRoofImg] = useState(false);
  const [roofEstimateNote, setRoofEstimateNote] = useState<string | null>(null);
  const [roofEstimateIsError, setRoofEstimateIsError] = useState(false);

  const compressRoofPhotoForAi = (file: File): Promise<{ base64: string; mimeType: string }> =>
    new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 480;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
          const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
          URL.revokeObjectURL(objectUrl);
          resolve({ base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
        } catch {
          URL.revokeObjectURL(objectUrl);
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || '');
            resolve({ base64: raw.split(',')[1] || '', mimeType: file.type || 'image/jpeg' });
          };
          reader.onerror = () => reject(new Error('Failed to read image file.'));
          reader.readAsDataURL(file);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Unsupported or unreadable image file.'));
      };
      img.src = objectUrl;
    });

  const handleRoofImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingRoofImg(true);
    setRoofEstimateNote(null);
    setRoofEstimateIsError(false);

    try {
      const { base64, mimeType } = await compressRoofPhotoForAi(file);
      const resp = await fetch('/api/estimate-roof-dimensions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64, mimeType }),
      });
      const rawText = await resp.text();
      let data: { estimated_length_m?: number; estimated_width_m?: number; explanation?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        throw new Error('Server took too long or returned an invalid response. Please retry or enter length and width manually.');
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to estimate roof dimensions from image.');
      }
      if (typeof data.estimated_length_m === 'number' && typeof data.estimated_width_m === 'number') {
        setRoofLength(data.estimated_length_m);
        setRoofWidth(data.estimated_width_m);
        setRoofEstimateIsError(false);
        setRoofEstimateNote(data.explanation || t.calculator.estimateSuccess);
        await executeCalculation({
          roofLength: data.estimated_length_m,
          roofWidth: data.estimated_width_m,
        });
      } else {
        throw new Error('Could not read roof dimensions from photo. Please enter manually.');
      }
    } catch (err) {
      setRoofEstimateIsError(true);
      setRoofEstimateNote(err instanceof Error ? err.message : 'Unable to estimate roof dimensions. Please enter manually.');
    } finally {
      setUploadingRoofImg(false);
    }
  };

  const roofArea = useMemo(
    () => Math.round(Math.max(0, roofLength) * Math.max(0, roofWidth) * 100) / 100,
    [roofLength, roofWidth],
  );
  const annualRainfallSum = useMemo(
    () => Math.round(monthlyRainfall.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) * 10) / 10,
    [monthlyRainfall],
  );

  useEffect(() => {
    if (initialCalculation) {
      setResult(initialCalculation);
      setLocationQuery(initialCalculation.location_name);
      setMonthlyRainfall(initialCalculation.monthly_rainfall_mm);
      setRoofLength(initialCalculation.roof_length_m);
      setRoofWidth(initialCalculation.roof_width_m);
      setRoofMaterial(initialCalculation.roof_material);
      setWaterTankerCapacity(initialCalculation.water_tanker_capacity_l ?? 5000);
      setHouseholdDemand(initialCalculation.household_demand_l_day);
      setRainfallSource(initialCalculation.rainfall_source);
      setRainfallPeriod(initialCalculation.rainfall_period);
      setIsManualRainfall(initialCalculation.is_manual_rainfall);
      return;
    }
    if (savedPlaceOnBoot) {
      void handleConfirmPlace(savedPlaceOnBoot);
      return;
    }
    handleCalculate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCalculation]);

  const handleSearchLocation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (locationQuery.trim().length < 2) {
      setLookupError('Enter at least 2 characters to search for a city or town.');
      setLookupState('error');
      return;
    }
    setLookupError('');
    setIpFallbackUsed(false);
    setLookupState('searching');
    setMatchedPlaces([]);
    try {
      const places = await searchLocations(locationQuery);
      setMatchedPlaces(places);
      setLookupState('ready');
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to geocode location.');
      setLookupState('error');
    }
  };

  const handleUseMyLocation = async () => {
    setGeoLoading(true);
    setLookupError('');
    setMatchedPlaces([]);
    setIpFallbackUsed(false);
    try {
      const { place, approximate } = await detectCurrentLocationPlace();
      setIpFallbackUsed(approximate);
      setGeoLoading(false);
      await handleConfirmPlace(place, undefined, approximate);
    } catch (err) {
      setGeoLoading(false);
      setLookupError(
        err instanceof Error ? err.message : t.weather.geoFailed,
      );
      setLookupState('error');
    }
  };

  const handleConfirmPlace = async (place: GeocodedPlace, periodOverride?: RainfallPeriodSelection, skipSavePlace = false) => {
    const targetPeriod = periodOverride ?? historicalPeriod;
    setSelectedPlace(place);
    setLocationQuery(place.display_name);
    if (!skipSavePlace) {
      saveActivePlace(place);
    }
    setMatchedPlaces([]);
    setLookupError('');
    setLookupState('fetching_rain');

    try {
      const rainData = await lookupHistoricalRainfall(place.latitude, place.longitude, targetPeriod);
      setMonthlyRainfall(rainData.monthly_rainfall_mm);
      setYearlyRainfall(rainData.yearly_rainfall_mm);
      setRainfallSource(rainData.source);
      setRainfallPeriod(rainData.period_label);
      setIsManualRainfall(false);
      setManualEditOpen(false);
      setLookupState('ready');

      await executeCalculation({
        locationName: place.display_name,
        lat: place.latitude,
        lon: place.longitude,
        source: rainData.source,
        period: rainData.period_label,
        manual: false,
        monthly: rainData.monthly_rainfall_mm,
        yearly: rainData.yearly_rainfall_mm,
      });
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? `${err.message} You can still edit monthly rainfall manually below.`
          : 'Historical rainfall lookup failed. Please enter rainfall manually.',
      );
      setLookupState('error');
    }
  };

  const executeCalculation = async (overrides?: {
    locationName?: string;
    lat?: number | null;
    lon?: number | null;
    source?: string;
    period?: string;
    manual?: boolean;
    monthly?: number[];
    yearly?: YearlyRainfallPoint[];
    roofLength?: number;
    roofWidth?: number;
  }) => {
    setCalcLoading(true);
    setCalcError('');
    setOfflineNote('');
    setSaveFeedback('idle');

    try {
      const payload = {
        location_name: overrides?.locationName ?? (selectedPlace?.display_name || locationQuery.trim() || 'Custom Site'),
        latitude: overrides?.lat ?? selectedPlace?.latitude ?? null,
        longitude: overrides?.lon ?? selectedPlace?.longitude ?? null,
        rainfall_source: overrides?.source ?? rainfallSource,
        rainfall_period: overrides?.period ?? rainfallPeriod,
        is_manual_rainfall: overrides?.manual ?? isManualRainfall,
        roof_length_m: overrides?.roofLength ?? roofLength,
        roof_width_m: overrides?.roofWidth ?? roofWidth,
        roof_material: roofMaterial,
        water_tanker_capacity_l: waterTankerCapacity,
        household_demand_l_day: householdDemand,
        monthly_rainfall_mm: overrides?.monthly ?? monthlyRainfall,
        yearly_rainfall_mm: overrides?.yearly !== undefined ? overrides.yearly : yearlyRainfall,
      };

      const res = await runCalculation(payload, false);
      setResult(res.calculation);
      if (res.offlineFallback) {
        setOfflineNote(t.calculator.offlineNote);
      }
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : 'Calculation failed. Check your input bounds.');
    } finally {
      setCalcLoading(false);
    }
  };

  const handleCalculate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await executeCalculation();
  };

  const handleMonthChange = (idx: number, rawVal: string) => {
    const val = Math.max(0, Math.min(3000, Number(rawVal) || 0));
    const next = [...monthlyRainfall];
    next[idx] = val;
    setMonthlyRainfall(next);
    setYearlyRainfall(undefined);
    setIsManualRainfall(true);
    setRainfallSource('Manual user entry / edited monthly profile');
    setRainfallPeriod('Custom 12-month manual distribution');
  };

  const handleSaveSnapshot = async () => {
    if (!result) return;
    setSaving(true);
    setSaveFeedback('idle');
    setSaveMessage('');
    try {
      await saveCalculationToSupabase(result);
      setSaveFeedback('saved');
      setSaveMessage(t.calculator.savedMsg);
      onSaved?.();
    } catch (err) {
      setSaveFeedback('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not save calculation.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySummary = async () => {
    if (!result) return;
    const matLabel = t.common.roofMaterials[result.roof_material]?.label ?? result.roof_material_label;
    const summary = [
      `Rainwise — ${result.location_name}`,
      `${result.annual_rainfall_mm} mm (${result.rainfall_period}; ${result.rainfall_source})`,
      `${result.roof_area_m2} m² (${matLabel}, ${result.runoff_coefficient})`,
      `${t.calculator.kpiGross}: ${Math.round(result.gross_collection_l).toLocaleString()} L/yr`,
      `${t.calculator.kpiUsable}: ${Math.round(result.usable_collection_l).toLocaleString()} L/yr (~${Math.round(result.avg_daily_collection_l).toLocaleString()} ${t.calculator.kpiDailySuffix})`,
      `${t.calculator.kpiTank}: ${result.recommended_tank_l.toLocaleString()} L`,
      `Tanker Equivalence: ~${result.annual_tanker_loads_saved} tanker loads (${result.water_tanker_capacity_l.toLocaleString()}L each)/yr`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setSaveFeedback('error');
      setSaveMessage('Clipboard unavailable in this browser context.');
    }
  };

  const handleDownloadPdf = () => {
    if (!result) return;
    downloadCalculationPdf(result);
    setDownloadedPdf(true);
    setTimeout(() => setDownloadedPdf(false), 2500);
  };

  const tankFillRatio = useMemo(() => {
    if (!result || result.recommended_tank_l <= 0) return 0.5;
    const avgMonthUsable = result.usable_collection_l / 12;
    return Math.max(0.12, Math.min(0.94, avgMonthUsable / result.recommended_tank_l));
  }, [result]);

  const rainIntensity = useMemo(
    () => Math.max(0.15, Math.min(1, annualRainfallSum / 1600)),
    [annualRainfallSum],
  );

  return (
    <div className="space-y-8">
      {/* Print-Only Feasibility Report Header */}
      {result && (
        <div className="hidden print-only border-b border-slate-300 pb-4 mb-6">
          <div className="flex items-baseline justify-between">
            <h1 className="font-display text-2xl font-bold text-slate-900">Rainwise</h1>
            <span className="text-xs text-slate-600">{new Date().toLocaleDateString()}</span>
          </div>
          <p className="mt-1 text-sm text-slate-700">
            <strong>{result.location_name}</strong> · {result.rainfall_source} ({result.rainfall_period})
          </p>
        </div>
      )}

      {/* Top Split: Calculator Form & Interactive 3D Catchment Preview */}
      <div className="no-print grid gap-6 lg:grid-cols-12 items-stretch">
        {/* Input Form Column */}
        <div className="lg:col-span-6 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--rw-text)]">
              {t.calculator.formTitle}
            </h2>
            <p className="mt-1 text-xs text-[var(--rw-text-muted)]">
              {t.calculator.formSubtitle}
            </p>
          </div>

          {/* Step 1: Location Lookup */}
          <form onSubmit={handleSearchLocation} className="space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-12 items-end">
              <div className="sm:col-span-7">
                <label htmlFor="rw-location-input" className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">
                  {t.calculator.locationLabel}
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--rw-text-muted)]" />
                  <input
                    id="rw-location-input"
                    type="text"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder={t.calculator.locationPlaceholder}
                    className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] pl-9 pr-3 py-2.5 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
                  />
                </div>
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="rw-year-select" className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">
                  {t.calculator.periodLabel}
                </label>
                <select
                  id="rw-year-select"
                  value={String(historicalPeriod)}
                  onChange={(e) => {
                    const val = e.target.value;
                    const nextPeriod: RainfallPeriodSelection =
                      val === '1990-2026' || val === '1990-2025' ? val : Number(val);
                    setHistoricalPeriod(nextPeriod);
                    if (selectedPlace) handleConfirmPlace(selectedPlace, nextPeriod);
                  }}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2.5 py-2.5 text-sm font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                >
                  <option value="1990-2026">{t.calculator.periodAvgOption}</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={lookupState === 'searching' || lookupState === 'fetching_rain' || geoLoading}
                className="inline-flex h-[40px] items-center gap-1.5 rounded-lg bg-[var(--rw-secondary)] px-4 text-xs font-semibold text-[var(--rw-secondary-ink)] transition-colors hover:bg-[var(--rw-secondary-hover)] whitespace-nowrap disabled:opacity-60"
              >
                <Search className="h-3.5 w-3.5" />
                {lookupState === 'searching' ? t.calculator.searching : t.calculator.findPlace}
              </button>
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={geoLoading || lookupState === 'searching' || lookupState === 'fetching_rain'}
                className="inline-flex h-[40px] items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3.5 text-xs font-semibold text-[var(--rw-text)] transition-colors hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap disabled:opacity-60"
              >
                <LocateFixed className="h-3.5 w-3.5 text-[var(--rw-accent-soft)]" />
                {geoLoading ? t.weather.locating : t.weather.myLocation}
              </button>
            </div>

            {ipFallbackUsed && lookupState !== 'error' && (
              <div className="rounded-lg border border-[var(--rw-warn-border)] bg-[var(--rw-warn-bg)] px-3 py-2 text-[11px] text-[var(--rw-warn-text)] space-y-1.5">
                <p>{t.calculator.ipLocationNote}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('rw-location-input') as HTMLInputElement | null;
                      el?.focus();
                      el?.select();
                    }}
                    className="font-semibold underline underline-offset-2"
                  >
                    {t.calculator.findPlace}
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

            {/* Matched Places Confirmation List */}
            {matchedPlaces.length > 0 && (
              <div className="rounded-lg border border-[var(--rw-secondary-border)] bg-[var(--rw-surface-sub)] p-2.5 space-y-1.5">
                <p className="px-1.5 text-xs font-medium text-[var(--rw-secondary-soft)]">
                  {t.calculator.confirmPromptPrefix}{' '}
                  {historicalPeriod === '1990-2026' || historicalPeriod === '1990-2025'
                    ? t.calculator.confirmPromptAvg
                    : `${historicalPeriod}`}{' '}
                  {t.calculator.confirmPromptSuffix}
                </p>
                <div className="divide-y divide-[var(--rw-border)]">
                  {matchedPlaces.map((place) => (
                    <button
                      key={`${place.id}-${place.latitude}`}
                      type="button"
                      onClick={() => handleConfirmPlace(place)}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs text-[var(--rw-text)] transition-colors hover:bg-[var(--rw-surface-hover)]"
                    >
                      <span className="font-medium">{place.display_name}</span>
                      <span className="font-mono-tabular text-[11px] text-[var(--rw-text-muted)]">
                        {place.latitude.toFixed(2)}, {place.longitude.toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {lookupState === 'fetching_rain' && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--rw-accent-border)] bg-[var(--rw-accent-tint)] px-3 py-2 text-xs text-[var(--rw-accent-soft)]">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {t.calculator.fetchingRainPrefix}{' '}
                  {historicalPeriod === '1990-2026' || historicalPeriod === '1990-2025'
                    ? t.calculator.fetchingRainAvg
                    : `${historicalPeriod}`}{' '}
                  {t.calculator.fetchingRainSuffix}
                </span>
              </div>
            )}

            {lookupError && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--rw-warn-border)] bg-[var(--rw-warn-bg)] px-3 py-2 text-xs text-[var(--rw-warn-text)]">
                <span>{lookupError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setManualEditOpen(true);
                    setLookupError('');
                  }}
                  className="shrink-0 font-semibold underline underline-offset-2"
                >
                  {t.calculator.editManually}
                </button>
              </div>
            )}

            {/* Provenance Metadata Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rw-border)] pt-2.5 text-xs text-[var(--rw-text-muted)]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[var(--rw-text)] font-medium font-mono-tabular">
                  {annualRainfallSum.toLocaleString()} mm/yr
                </span>
                <span aria-hidden="true">·</span>
                <span>{rainfallSource}</span>
                <span aria-hidden="true">·</span>
                <span>{rainfallPeriod}</span>
              </div>
              <button
                type="button"
                onClick={() => setManualEditOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[var(--rw-accent-soft)] hover:underline font-medium whitespace-nowrap"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {manualEditOpen ? t.calculator.hideMonthlyEditor : t.calculator.editRainfallBtn}
              </button>
            </div>
          </form>

          {/* Collapsible Manual Monthly Rainfall Editor */}
          {manualEditOpen && (
            <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--rw-text)]">{t.calculator.monthlyRainfallHeading}</span>
                <span className="font-mono-tabular font-semibold text-[var(--rw-accent-soft)]">
                  {t.calculator.totalLabel} {annualRainfallSum.toLocaleString()} mm
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {MONTH_NAMES.map((m, idx) => (
                  <label key={m} className="block">
                    <span className="block text-[11px] text-[var(--rw-text-muted)] mb-1">
                      {t.common.months[idx] ?? m}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={3000}
                      step="0.1"
                      value={monthlyRainfall[idx]}
                      onChange={(e) => handleMonthChange(idx, e.target.value)}
                      className="w-full rounded border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2 py-1.5 text-xs font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Roof & Demand Parameters */}
          <form onSubmit={handleCalculate} className="space-y-4">
            {/* Optional Roof Photo AI Dimension Estimator */}
            <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--rw-text)]">
                  {t.calculator.estimateRoofImage}
                </span>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--rw-secondary)] px-3 py-1.5 text-xs font-semibold text-[var(--rw-secondary-ink)] hover:bg-[var(--rw-secondary-hover)] cursor-pointer whitespace-nowrap">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingRoofImg ? t.calculator.estimatingRoof : 'Upload Roof Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleRoofImageUpload}
                    disabled={uploadingRoofImg}
                    className="hidden"
                  />
                </label>
              </div>

              {roofEstimateNote && (
                <p
                  className={`text-xs leading-relaxed ${
                    roofEstimateIsError ? 'text-[var(--rw-err-text)]' : 'text-[var(--rw-accent-soft)]'
                  }`}
                >
                  {roofEstimateNote}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.calculator.roofLengthLabel}</span>
                <input
                  type="number"
                  min={0.5}
                  max={500}
                  step="0.5"
                  value={roofLength}
                  onChange={(e) => setRoofLength(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.calculator.roofWidthLabel}</span>
                <input
                  type="number"
                  min={0.5}
                  max={500}
                  step="0.5"
                  value={roofWidth}
                  onChange={(e) => setRoofWidth(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                />
              </label>

              <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] px-3 py-2 flex flex-col justify-center">
                <span className="text-[11px] text-[var(--rw-text-muted)]">{t.calculator.calculatedAreaLabel}</span>
                <span className="font-mono-tabular text-base font-semibold text-[var(--rw-accent-soft)]">
                  {roofArea.toLocaleString()} m²
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.calculator.roofMaterialLabel}</span>
                <select
                  value={roofMaterial}
                  onChange={(e) => setRoofMaterial(e.target.value as RoofMaterialKey)}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                >
                  {(Object.keys(ROOF_MATERIALS) as RoofMaterialKey[]).map((key) => (
                    <option key={key} value={key}>
                      {t.common.roofMaterials[key].label} ({ROOF_MATERIALS[key].runoff_coefficient})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">
                  {t.calculator.demandLabel}
                </span>
                <input
                  type="number"
                  min={10}
                  max={100000}
                  step="10"
                  value={householdDemand}
                  onChange={(e) => setHouseholdDemand(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-1">
              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5 flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-[var(--rw-accent-soft)]" />
                  Water Tanker Capacity for Equivalence
                </span>
                <select
                  value={waterTankerCapacity}
                  onChange={(e) => setWaterTankerCapacity(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                >
                  <option value={2000}>2,000 Litres (Mini Tanker)</option>
                  <option value={5000}>5,000 Litres (Standard Water Tanker)</option>
                  <option value={10000}>10,000 Litres (Large Tanker)</option>
                  <option value={15000}>15,000 Litres (Heavy Commercial Tanker)</option>
                </select>
              </label>
            </div>

            {calcError && (
              <div className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
                {calcError}
              </div>
            )}
            {offlineNote && (
              <div className="rounded-lg border border-[var(--rw-accent-border)] bg-[var(--rw-accent-tint)] px-3 py-2 text-xs text-[var(--rw-accent-soft)]">
                {offlineNote}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={calcLoading}
                className="inline-flex items-center justify-center rounded-lg bg-[var(--rw-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap disabled:opacity-60"
              >
                {calcLoading ? t.calculator.calculatingBtn : t.calculator.calculateBtn}
              </button>

              {allowSave && result && (
                user ? (
                  <button
                    type="button"
                    onClick={handleSaveSnapshot}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-secondary-border)] bg-[var(--rw-secondary-tint)] px-4 py-2.5 text-sm font-medium text-[var(--rw-secondary-soft)] transition-colors hover:opacity-90 whitespace-nowrap disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? t.calculator.savingBtn : t.calculator.saveHistoryBtn}
                  </button>
                ) : (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-4 py-2.5 text-xs font-medium text-[var(--rw-text)] hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
                  >
                    {isConfigured ? t.calculator.signInToSave : t.calculator.signInRequired}
                  </Link>
                )
              )}
            </div>

            {saveMessage && (
              <p
                className={`text-xs ${
                  saveFeedback === 'saved' ? 'text-[var(--rw-ok-text)]' : 'text-[var(--rw-err-text)]'
                }`}
              >
                {saveMessage}
              </p>
            )}
          </form>
        </div>

        {/* Interactive 3D Twin Column */}
        <div className="lg:col-span-6 flex flex-col rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[var(--rw-text)]">
                {t.calculator.modelTitle}
              </h3>
              <p className="text-xs text-[var(--rw-text-muted)]">
                {t.calculator.modelSubtitle}
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[var(--rw-accent-soft)]">
              {t.common.roofMaterials[roofMaterial].shortLabel} ({ROOF_MATERIALS[roofMaterial].runoff_coefficient})
            </span>
          </div>

          <RainwiseScene
            roofMaterial={roofMaterial}
            rainIntensity={rainIntensity}
            tankFillRatio={tankFillRatio}
            roofLengthM={roofLength}
            roofWidthM={roofWidth}
            onRoofMaterialChange={setRoofMaterial}
            className="min-h-[380px] flex-1"
          />
        </div>
      </div>

      {/* Calculated Feasibility KPIs & Snapshot Actions */}
      {result && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--rw-text)] print:text-slate-900">
                {t.calculator.resultsHeadingPrefix} · {result.location_name}
              </h2>
              <p className="text-xs text-[var(--rw-text-muted)] print-muted">
                {t.calculator.resultsDisclaimer}
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface)] px-3.5 py-2 text-xs font-medium text-[var(--rw-text)] hover:border-[var(--rw-accent)] whitespace-nowrap"
              >
                {copiedSummary ? (
                  <Check className="h-3.5 w-3.5 text-[var(--rw-ok-icon)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedSummary ? t.calculator.copiedSummary : t.calculator.copySummary}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--rw-secondary)] px-3.5 py-2 text-xs font-semibold text-[var(--rw-secondary-ink)] hover:bg-[var(--rw-secondary-hover)] whitespace-nowrap"
              >
                {downloadedPdf ? <Check className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                {downloadedPdf ? t.calculator.pdfDownloaded : t.calculator.downloadPdf}
              </button>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="print-surface rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-4">
              <p className="text-xs text-[var(--rw-text-muted)] print-muted">{t.calculator.kpiGross}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--rw-text)] print:text-slate-900">
                {Math.round(result.gross_collection_l).toLocaleString()} L
              </p>
              <p className="mt-1 text-xs text-[var(--rw-text-muted)] print-muted">
                {result.roof_area_m2} m² × {result.annual_rainfall_mm} mm × {result.runoff_coefficient}
              </p>
            </div>

            <div className="print-surface rounded-xl border border-[var(--rw-accent-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-4">
              <p className="text-xs font-medium text-[var(--rw-accent-soft)] print-muted">{t.calculator.kpiUsable}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--rw-accent-soft)] print:text-slate-900">
                {Math.round(result.usable_collection_l).toLocaleString()} L
              </p>
              <p className="mt-1 text-xs text-[var(--rw-text-muted)] print-muted">
                ~{Math.round(result.avg_daily_collection_l).toLocaleString()} {t.calculator.kpiDailySuffix} ·{' '}
                {result.demand_coverage_pct}{t.calculator.kpiDemandPctSuffix}
              </p>
            </div>

            <div className="print-surface rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-4">
              <p className="text-xs text-[var(--rw-text-muted)] print-muted">{t.calculator.kpiTank}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--rw-secondary-soft)] print:text-slate-900">
                {result.recommended_tank_l.toLocaleString()} L
              </p>
              <p className="mt-1 text-xs text-[var(--rw-text-muted)] print-muted">
                {t.calculator.kpiTankSub}
              </p>
            </div>

            <div className="print-surface rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-4">
              <p className="text-xs text-[var(--rw-text-muted)] print-muted">Water Tanker Equivalence</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--rw-text)] print:text-slate-900">
                ~{result.annual_tanker_loads_saved} loads/yr
              </p>
              <p className="mt-1 text-xs text-[var(--rw-accent-soft)] print-muted">
                Based on {result.water_tanker_capacity_l.toLocaleString()}L tanker capacity (${result.indicative_cost.toLocaleString()} est. cost)
              </p>
            </div>
          </div>

          {/* Interactive Recharts Visualizations */}
          <ResultsCharts result={result} />

          {/* Interactive Cost & ROI Estimator */}
          <CostEstimator result={result} />

          {/* Guidance & Transparent Assumptions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="print-surface rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 space-y-2.5">
              <h3 className="font-display text-base font-semibold text-[var(--rw-text)] flex items-center gap-2">
                <Truck className="h-4 w-4 text-[var(--rw-accent-soft)]" />
                Optimal Tank & Tanker Capacity Suggestion
              </h3>
              <p className="text-sm leading-relaxed text-[var(--rw-accent-soft)] font-medium print-muted">
                {result.tanker_suggestion_text}
              </p>
              <p className="text-xs text-[var(--rw-text-body)] print-muted">
                {result.harvesting_method}
              </p>
              <p className="text-xs text-[var(--rw-text-muted)] print-muted">
                {t.calculator.waterQualityPrefix}{' '}
                {t.common.roofMaterials[result.roof_material]?.waterQualityNote ?? result.assumptions.water_quality_note}
              </p>
            </section>

            <section className="print-surface rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 space-y-2">
              <h3 className="font-display text-base font-semibold text-[var(--rw-text)]">
                {t.calculator.assumptionsTitle}
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--rw-text-body)] print-muted">
                <li>
                  <strong className="text-[var(--rw-text)] print:text-slate-900">{t.calculator.labelFormula}</strong>{' '}
                  {result.assumptions.formula}
                </li>
                <li>
                  <strong className="text-[var(--rw-text)] print:text-slate-900">{t.calculator.labelSystemLoss}</strong>{' '}
                  {result.assumptions.system_loss_explanation}
                </li>
                <li>
                  <strong className="text-[var(--rw-text)] print:text-slate-900">{t.calculator.labelTankSizing}</strong>{' '}
                  {result.assumptions.tank_sizing_basis}
                </li>
                <li>
                  <strong className="text-[var(--rw-text)] print:text-slate-900">{t.calculator.labelCostEstimate}</strong>{' '}
                  {result.assumptions.cost_disclaimer}
                </li>
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
