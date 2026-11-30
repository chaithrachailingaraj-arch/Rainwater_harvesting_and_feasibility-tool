import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  MapPin,
  Printer,
  RefreshCw,
  Save,
  Search,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  lookupHistoricalRainfall,
  runCalculation,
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
} from '../lib/rainwiseMath';
import { RainwiseScene } from './three/RainwiseScene';
import { ResultsCharts } from './ResultsCharts';

interface CalculatorWorkspaceProps {
  initialCalculation?: CalculationResult | null;
  defaultTariffPerKl?: number;
  defaultHouseholdSize?: number;
  defaultLocation?: string;
  onSaved?: () => void;
  allowSave?: boolean;
}

const DEFAULT_MONTHLY_RAIN = [98, 76, 72, 54, 48, 32, 18, 22, 41, 78, 114, 121];

export function CalculatorWorkspace({
  initialCalculation = null,
  defaultTariffPerKl = 2.5,
  defaultHouseholdSize = 3,
  defaultLocation = '',
  onSaved,
  allowSave = true,
}: CalculatorWorkspaceProps) {
  const { user, isConfigured } = useAuth();
  const { t } = useLanguage();
  const lastCompletedYear = new Date().getUTCFullYear() - 1;

  // Location & Historical Rainfall Lookup State
  const [locationQuery, setLocationQuery] = useState(
    initialCalculation?.location_name || defaultLocation || 'Portland, Oregon',
  );
  const [matchedPlaces, setMatchedPlaces] = useState<GeocodedPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<GeocodedPlace | null>(null);
  const [historicalPeriod, setHistoricalPeriod] = useState<RainfallPeriodSelection>('1990-2025');
  const [lookupState, setLookupState] = useState<'idle' | 'searching' | 'fetching_rain' | 'ready' | 'error'>('idle');
  const [lookupError, setLookupError] = useState<string>('');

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

  // Roof & Demand Inputs
  const [roofLength, setRoofLength] = useState<number>(initialCalculation?.roof_length_m ?? 12);
  const [roofWidth, setRoofWidth] = useState<number>(initialCalculation?.roof_width_m ?? 9);
  const [roofMaterial, setRoofMaterial] = useState<RoofMaterialKey>(
    (initialCalculation?.roof_material as RoofMaterialKey) || 'metal_sheet',
  );
  const [systemLossPct, setSystemLossPct] = useState<number>(
    Math.round((initialCalculation?.system_loss_rate ?? 0.15) * 100),
  );
  const [householdDemand, setHouseholdDemand] = useState<number>(
    initialCalculation?.household_demand_l_day ?? defaultHouseholdSize * 110,
  );
  const [waterTariff, setWaterTariff] = useState<number>(defaultTariffPerKl);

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
  const [roofImagePreview, setRoofImagePreview] = useState<string | null>(null);
  const [roofEstimateNote, setRoofEstimateNote] = useState<string | null>(null);

  const handleRoofImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRoofImg(true);
    setRoofEstimateNote(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1];
      const mimeType = file.type || 'image/jpeg';
      setRoofImagePreview(dataUrl);

      try {
        const resp = await fetch('/api/estimate-roof-dimensions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64, mimeType }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to estimate roof dimensions from image.');
        }
        if (typeof data.estimated_length_m === 'number' && typeof data.estimated_width_m === 'number') {
          setRoofLength(data.estimated_length_m);
          setRoofWidth(data.estimated_width_m);
          setRoofEstimateNote(data.explanation || t.calculator.estimateSuccess);
          await executeCalculation({
            roofLength: data.estimated_length_m,
            roofWidth: data.estimated_width_m,
          });
        }
      } catch (err) {
        setRoofEstimateNote(err instanceof Error ? err.message : 'Unable to estimate roof dimensions. Please enter manually.');
      } finally {
        setUploadingRoofImg(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const roofArea = useMemo(
    () => Math.round(Math.max(0, roofLength) * Math.max(0, roofWidth) * 100) / 100,
    [roofLength, roofWidth],
  );
  const annualRainfallSum = useMemo(
    () => Math.round(monthlyRainfall.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) * 10) / 10,
    [monthlyRainfall],
  );

  // Run initial calculation on mount or when initialCalculation changes
  useEffect(() => {
    if (initialCalculation) {
      setResult(initialCalculation);
      setLocationQuery(initialCalculation.location_name);
      setMonthlyRainfall(initialCalculation.monthly_rainfall_mm);
      setRoofLength(initialCalculation.roof_length_m);
      setRoofWidth(initialCalculation.roof_width_m);
      setRoofMaterial(initialCalculation.roof_material);
      setSystemLossPct(Math.round(initialCalculation.system_loss_rate * 100));
      setHouseholdDemand(initialCalculation.household_demand_l_day);
      setRainfallSource(initialCalculation.rainfall_source);
      setRainfallPeriod(initialCalculation.rainfall_period);
      setIsManualRainfall(initialCalculation.is_manual_rainfall);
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

  const handleConfirmPlace = async (place: GeocodedPlace, periodOverride?: RainfallPeriodSelection) => {
    const targetPeriod = periodOverride ?? historicalPeriod;
    setSelectedPlace(place);
    setLocationQuery(place.display_name);
    setMatchedPlaces([]);
    setLookupError('');
    setLookupState('fetching_rain');

    try {
      const rainData = await lookupHistoricalRainfall(place.latitude, place.longitude, targetPeriod);
      setMonthlyRainfall(rainData.monthly_rainfall_mm);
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
        system_loss_rate: systemLossPct / 100,
        household_demand_l_day: householdDemand,
        water_tariff_per_kl: waterTariff,
        monthly_rainfall_mm: overrides?.monthly ?? monthlyRainfall,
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
      `${t.calculator.kpiUsable} (${Math.round((1 - result.system_loss_rate) * 100)}%): ${Math.round(result.usable_collection_l).toLocaleString()} L/yr (~${Math.round(result.avg_daily_collection_l).toLocaleString()} ${t.calculator.kpiDailySuffix})`,
      `${t.calculator.kpiTank}: ${result.recommended_tank_l.toLocaleString()} L`,
      `${t.calculator.kpiCost}: $${result.indicative_cost.toLocaleString()} · ${t.calculator.kpiSavingsPrefix} $${result.estimated_annual_savings.toLocaleString()}/yr`,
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

  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rainwise-${result.location_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0E1730] p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-50">
              {t.calculator.formTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t.calculator.formSubtitle}
            </p>
          </div>

          {/* Step 1: Location Lookup */}
          <form onSubmit={handleSearchLocation} className="space-y-3">
            <div className="flex flex-wrap sm:flex-nowrap items-end gap-2.5">
              <div className="flex-1 min-w-[180px]">
                <label htmlFor="rw-location-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.calculator.locationLabel}
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="rw-location-input"
                    type="text"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder={t.calculator.locationPlaceholder}
                    className="w-full rounded-lg border border-slate-700 bg-[#070D1F] pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                  />
                </div>
              </div>
              <div className="w-36 sm:w-40">
                <label htmlFor="rw-year-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.calculator.periodLabel}
                </label>
                <select
                  id="rw-year-select"
                  value={String(historicalPeriod)}
                  onChange={(e) => {
                    const val = e.target.value;
                    const nextPeriod: RainfallPeriodSelection = val === '1990-2025' ? '1990-2025' : Number(val);
                    setHistoricalPeriod(nextPeriod);
                    if (selectedPlace) handleConfirmPlace(selectedPlace, nextPeriod);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2.5 py-2.5 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                >
                  <option value="1990-2025">{t.calculator.periodAvgOption}</option>
                  {[0, 1, 2, 3, 4].map((offset) => {
                    const yr = lastCompletedYear - offset;
                    return (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    );
                  })}
                </select>
              </div>
              <button
                type="submit"
                disabled={lookupState === 'searching' || lookupState === 'fetching_rain'}
                className="inline-flex h-[42px] items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Search className="h-3.5 w-3.5" />
                {lookupState === 'searching' ? t.calculator.searching : t.calculator.findPlace}
              </button>
            </div>

            {/* Matched Places Confirmation List */}
            {matchedPlaces.length > 0 && (
              <div className="rounded-lg border border-violet-500/40 bg-[#091124] p-2.5 space-y-1.5">
                <p className="px-1.5 text-xs font-medium text-violet-200">
                  {t.calculator.confirmPromptPrefix}{' '}
                  {historicalPeriod === '1990-2025'
                    ? t.calculator.confirmPromptAvg
                    : `${historicalPeriod}`}{' '}
                  {t.calculator.confirmPromptSuffix}
                </p>
                <div className="divide-y divide-slate-800/80">
                  {matchedPlaces.map((place) => (
                    <button
                      key={`${place.id}-${place.latitude}`}
                      type="button"
                      onClick={() => handleConfirmPlace(place)}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs text-slate-200 transition-colors hover:bg-slate-800/70"
                    >
                      <span className="font-medium">{place.display_name}</span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        {place.latitude.toFixed(2)}, {place.longitude.toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {lookupState === 'fetching_rain' && (
              <div className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-200">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {t.calculator.fetchingRainPrefix}{' '}
                  {historicalPeriod === '1990-2025'
                    ? t.calculator.fetchingRainAvg
                    : `${historicalPeriod}`}{' '}
                  {t.calculator.fetchingRainSuffix}
                </span>
              </div>
            )}

            {lookupError && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                <span>{lookupError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setManualEditOpen(true);
                    setLookupError('');
                  }}
                  className="shrink-0 font-semibold text-amber-100 underline underline-offset-2"
                >
                  {t.calculator.editManually}
                </button>
              </div>
            )}

            {/* Provenance Metadata Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2.5 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-slate-200 font-medium font-mono-tabular">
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
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-medium whitespace-nowrap"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {manualEditOpen ? t.calculator.hideMonthlyEditor : t.calculator.editRainfallBtn}
              </button>
            </div>
          </form>

          {/* Collapsible Manual Monthly Rainfall Editor */}
          {manualEditOpen && (
            <div className="rounded-lg border border-slate-700/80 bg-[#080E20] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">{t.calculator.monthlyRainfallHeading}</span>
                <span className="font-mono-tabular text-cyan-300">
                  {t.calculator.totalLabel} {annualRainfallSum.toLocaleString()} mm
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {MONTH_NAMES.map((m, idx) => (
                  <label key={m} className="block">
                    <span className="block text-[11px] text-slate-400 mb-1">
                      {t.common.months[idx] ?? m}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={3000}
                      step="0.1"
                      value={monthlyRainfall[idx]}
                      onChange={(e) => handleMonthChange(idx, e.target.value)}
                      className="w-full rounded border border-slate-700 bg-[#0E1730] px-2 py-1.5 text-xs font-mono-tabular text-slate-100 focus:border-cyan-400"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Roof & Demand Parameters */}
          <form onSubmit={handleCalculate} className="space-y-4">
            {/* Optional Roof Photo AI Dimension Estimator */}
            <div className="rounded-lg border border-slate-700/80 bg-[#080E20] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-200">
                  {t.calculator.estimateRoofImage}
                </span>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer whitespace-nowrap">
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
                <p className="text-xs text-cyan-300 leading-relaxed">
                  {roofEstimateNote}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.calculator.roofLengthLabel}</span>
                <input
                  type="number"
                  min={0.5}
                  max={500}
                  step="0.5"
                  value={roofLength}
                  onChange={(e) => setRoofLength(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.calculator.roofWidthLabel}</span>
                <input
                  type="number"
                  min={0.5}
                  max={500}
                  step="0.5"
                  value={roofWidth}
                  onChange={(e) => setRoofWidth(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                />
              </label>

              <div className="rounded-lg border border-slate-800 bg-[#091124] px-3 py-2 flex flex-col justify-center">
                <span className="text-[11px] text-slate-400">{t.calculator.calculatedAreaLabel}</span>
                <span className="font-mono-tabular text-base font-semibold text-cyan-300">
                  {roofArea.toLocaleString()} m²
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.calculator.roofMaterialLabel}</span>
                <select
                  value={roofMaterial}
                  onChange={(e) => setRoofMaterial(e.target.value as RoofMaterialKey)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400"
                >
                  {(Object.keys(ROOF_MATERIALS) as RoofMaterialKey[]).map((key) => (
                    <option key={key} value={key}>
                      {t.common.roofMaterials[key].label} ({ROOF_MATERIALS[key].runoff_coefficient})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.calculator.demandLabel}
                </span>
                <input
                  type="number"
                  min={10}
                  max={100000}
                  step="10"
                  value={householdDemand}
                  onChange={(e) => setHouseholdDemand(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.calculator.lossLabel}
                </span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="1"
                  value={systemLossPct}
                  onChange={(e) => setSystemLossPct(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.calculator.tariffLabel}
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.25"
                  value={waterTariff}
                  onChange={(e) => setWaterTariff(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                />
              </label>
            </div>

            {calcError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                {calcError}
              </div>
            )}
            {offlineNote && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/25 px-3 py-2 text-xs text-cyan-200">
                {offlineNote}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={calcLoading}
                className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap disabled:opacity-60"
              >
                {calcLoading ? t.calculator.calculatingBtn : t.calculator.calculateBtn}
              </button>

              {allowSave && result && (
                user ? (
                  <button
                    type="button"
                    onClick={handleSaveSnapshot}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-600/20 px-4 py-2.5 text-sm font-medium text-violet-100 transition-colors hover:bg-violet-600/35 whitespace-nowrap disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? t.calculator.savingBtn : t.calculator.saveHistoryBtn}
                  </button>
                ) : (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-4 py-2.5 text-xs font-medium text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
                  >
                    {isConfigured ? t.calculator.signInToSave : t.calculator.signInRequired}
                  </Link>
                )
              )}
            </div>

            {saveMessage && (
              <p
                className={`text-xs ${
                  saveFeedback === 'saved' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {saveMessage}
              </p>
            )}
          </form>
        </div>

        {/* Interactive 3D Twin Column */}
        <div className="lg:col-span-6 flex flex-col rounded-xl border border-slate-800/90 bg-[#0E1730] p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                {t.calculator.modelTitle}
              </h3>
              <p className="text-xs text-slate-400">
                {t.calculator.modelSubtitle}
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-cyan-300">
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
              <h2 className="font-display text-2xl font-bold text-slate-50 print:text-slate-900">
                {t.calculator.resultsHeadingPrefix} · {result.location_name}
              </h2>
              <p className="text-xs text-slate-400 print-muted">
                {t.calculator.resultsDisclaimer}
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E1730] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 whitespace-nowrap"
              >
                {copiedSummary ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSummary ? t.calculator.copiedSummary : t.calculator.copySummary}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E1730] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {t.calculator.exportJson}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
              >
                {downloadedPdf ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <FileText className="h-3.5 w-3.5" />}
                {downloadedPdf ? t.calculator.pdfDownloaded : t.calculator.downloadPdf}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                title={t.calculator.printBtn}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E1730] px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-400/50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                {t.calculator.printBtn}
              </button>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="print-surface rounded-xl border border-slate-800 bg-[#0E1730] p-4">
              <p className="text-xs text-slate-400 print-muted">{t.calculator.kpiGross}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-50 print:text-slate-900">
                {Math.round(result.gross_collection_l).toLocaleString()} L
              </p>
              <p className="mt-1 text-xs text-slate-400 print-muted">
                {result.roof_area_m2} m² × {result.annual_rainfall_mm} mm × {result.runoff_coefficient}
              </p>
            </div>

            <div className="print-surface rounded-xl border border-cyan-500/30 bg-[#0E1730] p-4">
              <p className="text-xs text-cyan-300 print-muted">{t.calculator.kpiUsable}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-cyan-300 print:text-slate-900">
                {Math.round(result.usable_collection_l).toLocaleString()} L
              </p>
              <p className="mt-1 text-xs text-slate-400 print-muted">
                ~{Math.round(result.avg_daily_collection_l).toLocaleString()} {t.calculator.kpiDailySuffix} ·{' '}
                {result.demand_coverage_pct}{t.calculator.kpiDemandPctSuffix}
              </p>
            </div>

            <div className="print-surface rounded-xl border border-slate-800 bg-[#0E1730] p-4">
              <p className="text-xs text-slate-400 print-muted">{t.calculator.kpiTank}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-violet-300 print:text-slate-900">
                {result.recommended_tank_l.toLocaleString()} L
              </p>
              <p className="mt-1 text-xs text-slate-400 print-muted">
                {t.calculator.kpiTankSub}
              </p>
            </div>

            <div className="print-surface rounded-xl border border-slate-800 bg-[#0E1730] p-4">
              <p className="text-xs text-slate-400 print-muted">{t.calculator.kpiCost}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-50 print:text-slate-900">
                ${result.indicative_cost.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-emerald-300 print-muted">
                {t.calculator.kpiSavingsPrefix} ${result.estimated_annual_savings.toLocaleString()}/yr
                {result.estimated_payback_years ? ` (~${result.estimated_payback_years} ${t.calculator.kpiPaybackSuffix})` : ''}
              </p>
            </div>
          </div>

          {/* Interactive Recharts Visualizations */}
          <ResultsCharts result={result} />

          {/* Guidance & Transparent Assumptions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="print-surface rounded-xl border border-slate-800 bg-[#0E1730] p-5 space-y-2.5">
              <h3 className="font-display text-base font-semibold text-slate-100">
                {t.calculator.methodCardTitle}
              </h3>
              <p className="text-sm leading-relaxed text-slate-300 print-muted">
                {result.harvesting_method}
              </p>
              <p className="text-xs text-slate-400 print-muted">
                {t.calculator.waterQualityPrefix}{' '}
                {t.common.roofMaterials[result.roof_material]?.waterQualityNote ?? result.assumptions.water_quality_note}
              </p>
            </section>

            <section className="print-surface rounded-xl border border-slate-800 bg-[#0E1730] p-5 space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-100">
                {t.calculator.assumptionsTitle}
              </h3>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300 print-muted">
                <li>
                  <strong className="text-slate-200 print:text-slate-900">{t.calculator.labelFormula}</strong>{' '}
                  {result.assumptions.formula}
                </li>
                <li>
                  <strong className="text-slate-200 print:text-slate-900">{t.calculator.labelSystemLoss}</strong>{' '}
                  {result.assumptions.system_loss_explanation}
                </li>
                <li>
                  <strong className="text-slate-200 print:text-slate-900">{t.calculator.labelTankSizing}</strong>{' '}
                  {result.assumptions.tank_sizing_basis}
                </li>
                <li>
                  <strong className="text-slate-200 print:text-slate-900">{t.calculator.labelCostEstimate}</strong>{' '}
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
