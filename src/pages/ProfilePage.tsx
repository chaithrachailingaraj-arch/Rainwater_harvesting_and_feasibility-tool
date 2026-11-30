import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  deleteCalculationRecord,
  fetchCalculationHistory,
  fetchProfile,
  updateProfile,
  type SavedCalculationRecord,
  type UserProfileRecord,
} from '../lib/apiClient';
import { type RoofMaterialKey } from '../lib/rainwiseMath';

export function ProfilePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  // Profile state
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [defaultLocation, setDefaultLocation] = useState('');
  const [householdSize, setHouseholdSize] = useState(3);
  const [waterTariff, setWaterTariff] = useState(2.5);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{ type: 'idle' | 'success' | 'error'; msg: string }>({
    type: 'idle',
    msg: '',
  });

  // Calculation history state
  const [history, setHistory] = useState<SavedCalculationRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [deletingCalcId, setDeletingCalcId] = useState<string | null>(null);

  const loadAllData = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');

    try {
      const p = await fetchProfile();
      setProfile(p);
      setFullName(p.full_name || '');
      setDefaultLocation(p.location_name || '');
      setHouseholdSize(p.household_size || 3);
      setWaterTariff(p.water_tariff_per_kl ?? 2.5);
    } catch (err) {
      setProfileStatus({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Unable to load profile details.',
      });
    }

    try {
      const rows = await fetchCalculationHistory();
      setHistory(rows);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to load saved calculation history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setProfileStatus({ type: 'error', msg: t.profile.nameEmptyError });
      return;
    }
    setProfileSaving(true);
    setProfileStatus({ type: 'idle', msg: '' });
    try {
      const updated = await updateProfile({
        full_name: fullName.trim(),
        location_name: defaultLocation.trim(),
        household_size: Number(householdSize),
        water_tariff_per_kl: Number(waterTariff),
      });
      setProfile(updated);
      setProfileStatus({ type: 'success', msg: t.profile.savedSuccess });
    } catch (err) {
      setProfileStatus({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleDeleteCalc = async (id: string) => {
    setDeletingCalcId(id);
    try {
      await deleteCalculationRecord(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Failed to delete calculation.');
    } finally {
      setDeletingCalcId(null);
    }
  };

  // Portfolio metrics computed strictly from the user's own saved calculation records
  const portfolioStats = useMemo(() => {
    if (history.length === 0) {
      return { totalUsableL: 0, totalRoofM2: 0, totalEstSavings: 0, maxUsableL: 0 };
    }
    const totalUsableL = history.reduce((acc, row) => acc + Number(row.usable_collection_l || 0), 0);
    const totalRoofM2 = history.reduce((acc, row) => acc + Number(row.roof_area_m2 || 0), 0);
    const totalEstSavings = history.reduce((acc, row) => acc + Number(row.estimated_annual_savings || 0), 0);
    const maxUsableL = Math.max(...history.map((r) => Number(r.usable_collection_l || 0)));
    return { totalUsableL, totalRoofM2, totalEstSavings, maxUsableL };
  }, [history]);

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-10">
      {/* Profile Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-violet-300">
            {t.profile.kickerPrefix} · {profile?.email || user?.email}
          </p>
          <h1 className="font-display text-3xl font-bold text-slate-50">
            {fullName || t.profile.defaultTitle}
          </h1>
          <p className="text-sm text-slate-300">
            {t.profile.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/maintenance"
            className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0E1730] px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-200 whitespace-nowrap"
          >
            {t.profile.openMaintenanceBtn}
          </Link>
          <Link
            to="/calculator"
            className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
          >
            {t.profile.newCalcBtn}
          </Link>
        </div>
      </div>

      {/* Top Grid: Profile Details Form + Water Collection Portfolio Timeline */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Account & Household Defaults */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              {t.profile.defaultsTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t.profile.defaultsSubtitle}
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.profile.fullNameLabel}</span>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.profile.primaryLocationLabel}</span>
              <input
                type="text"
                maxLength={180}
                value={defaultLocation}
                onChange={(e) => setDefaultLocation(e.target.value)}
                placeholder={t.profile.primaryLocationPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.profile.householdSizeLabel}</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={householdSize}
                  onChange={(e) => setHouseholdSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm font-mono-tabular text-slate-100 focus:border-cyan-400"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">{t.profile.waterTariffLabel}</span>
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

            {profileStatus.msg && (
              <p className={`text-xs ${profileStatus.type === 'success' ? 'text-emerald-300' : 'text-rose-300'}`}>
                {profileStatus.msg}
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex items-center justify-center rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60"
            >
              {profileSaving ? t.profile.savingProfileBtn : t.profile.saveProfileBtn}
            </button>
          </form>
        </section>

        {/* Distinctive Collection Portfolio & Water Impact Timeline */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                {t.profile.portfolioTitle}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t.profile.portfolioSubtitle}
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-cyan-300">
              {history.length} {history.length === 1 ? t.profile.savedSiteSingular : t.profile.savedSitePlural}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
              <p className="text-[11px] text-slate-400">{t.profile.combinedPotential}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-cyan-300">
                {Math.round(portfolioStats.totalUsableL).toLocaleString()} L
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
              <p className="text-[11px] text-slate-400">{t.profile.totalRoof}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-100">
                {Math.round(portfolioStats.totalRoofM2).toLocaleString()} m²
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
              <p className="text-[11px] text-slate-400">{t.profile.combinedSavings}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-violet-300">
                ${Math.round(portfolioStats.totalEstSavings).toLocaleString()}/yr
              </p>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-700/80 bg-[#091124] p-6 text-center text-xs text-slate-400">
              {t.profile.emptyPortfolio}
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {history.slice(0, 5).map((item) => {
                const barWidth =
                  portfolioStats.maxUsableL > 0
                    ? Math.max(8, Math.round((Number(item.usable_collection_l) / portfolioStats.maxUsableL) * 100))
                    : 15;
                return (
                  <div key={item.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200 truncate max-w-[60%]">
                        {item.location_name}
                        <span className="text-slate-400 font-normal"> · {new Date(item.created_at).toLocaleDateString()}</span>
                      </span>
                      <span className="font-mono-tabular text-cyan-300">
                        {Math.round(Number(item.usable_collection_l)).toLocaleString()} L/yr
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Saved Calculation History */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-100">
              {t.profile.historyTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t.profile.historySubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-400/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.common.refresh}
          </button>
        </div>

        {historyLoading ? (
          <div className="space-y-3">
            <div className="h-14 rounded-lg bg-slate-800/60" />
            <div className="h-14 rounded-lg bg-slate-800/60" />
          </div>
        ) : historyError ? (
          <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
            <span>{historyError}</span>
            <button type="button" onClick={loadAllData} className="font-semibold underline">
              {t.common.retry}
            </button>
          </div>
        ) : history.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-700 bg-[#091124] p-8 text-center space-y-3">
            <p className="text-sm text-slate-300">{t.profile.emptyHistory}</p>
            <Link
              to="/calculator"
              className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              {t.profile.runFirstBtn}
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {history.map((item) => {
              const matLabel =
                t.common.roofMaterials[item.roof_material as RoofMaterialKey]?.label || item.roof_material;
              return (
                <div
                  key={item.id}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-sm font-semibold text-slate-100">{item.location_name}</h3>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="font-mono-tabular text-xs text-slate-400">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span>{item.rainfall_period}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{item.annual_rainfall_mm} mm</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.roof_area_m2} m² {matLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-cyan-300 font-medium">
                        {Math.round(Number(item.usable_collection_l)).toLocaleString()} {t.profile.usableSuffix}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-violet-300">
                        {item.recommended_tank_l.toLocaleString()} {t.profile.tankSuffix}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/calculator', { state: { snapshot: item } })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t.profile.openSnapshot}
                    </button>
                    <button
                      type="button"
                      disabled={deletingCalcId === item.id}
                      onClick={() => handleDeleteCalc(item.id)}
                      aria-label={`${t.common.remove} ${item.location_name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs text-rose-300 hover:border-rose-500/60 hover:bg-rose-950/30 whitespace-nowrap disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingCalcId === item.id ? t.common.removing : t.common.remove}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
