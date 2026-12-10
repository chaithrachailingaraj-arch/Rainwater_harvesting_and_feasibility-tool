import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ExternalLink, Palette, RefreshCw, Trash2 } from 'lucide-react';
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
import { applyTheme, THEME_OPTIONS, useThemePalette } from '../lib/theme';

export function ProfilePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const activePalette = useThemePalette();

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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--rw-border)] pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--rw-secondary-soft)]">
            {t.profile.kickerPrefix} · {profile?.email || user?.email}
          </p>
          <h1 className="font-display text-3xl font-bold text-[var(--rw-text)]">
            {fullName || t.profile.defaultTitle}
          </h1>
          <p className="text-sm text-[var(--rw-text-body)]">
            {t.profile.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/maintenance"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--rw-text)] transition-colors hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
          >
            {t.profile.openMaintenanceBtn}
          </Link>
          <Link
            to="/calculator"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--rw-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap"
          >
            {t.profile.newCalcBtn}
          </Link>
        </div>
      </div>

      {/* Top Grid: Profile Settings Column + Water Collection Portfolio Timeline */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Settings Column: Account Defaults + Website Theme */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--rw-text)]">
              {t.profile.defaultsTitle}
            </h2>
            <p className="mt-1 text-xs text-[var(--rw-text-muted)]">
              {t.profile.defaultsSubtitle}
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.profile.fullNameLabel}</span>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.profile.primaryLocationLabel}</span>
              <input
                type="text"
                maxLength={180}
                value={defaultLocation}
                onChange={(e) => setDefaultLocation(e.target.value)}
                placeholder={t.profile.primaryLocationPlaceholder}
                className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.profile.householdSizeLabel}</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={householdSize}
                  onChange={(e) => setHouseholdSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">{t.profile.waterTariffLabel}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.25"
                  value={waterTariff}
                  onChange={(e) => setWaterTariff(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                />
              </label>
            </div>

            {profileStatus.msg && (
              <p
                className={`text-xs ${
                  profileStatus.type === 'success' ? 'text-[var(--rw-ok-text)]' : 'text-[var(--rw-err-text)]'
                }`}
              >
                {profileStatus.msg}
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex items-center justify-center rounded-lg bg-[var(--rw-secondary)] px-4 py-2.5 text-xs font-semibold text-[var(--rw-secondary-ink)] transition-colors hover:bg-[var(--rw-secondary-hover)] disabled:opacity-60"
            >
              {profileSaving ? t.profile.savingProfileBtn : t.profile.saveProfileBtn}
            </button>
          </form>
          </section>

          {/* Appearance & Website Theme Settings */}
          <section
            aria-label={t.profile.themeTitle}
            className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <Palette className="mt-0.5 h-4 w-4 text-[var(--rw-accent-soft)] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--rw-text)]">
                  {t.profile.themeTitle}
                </h2>
                <p className="mt-1 text-xs text-[var(--rw-text-muted)]">
                  {t.profile.themeSubtitle}
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {THEME_OPTIONS.map((opt) => {
                const isSelected = activePalette.id === opt.id;
                const modeLabel = opt.mode === 'Light' ? t.profile.themeLightLabel : t.profile.themeDarkLabel;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => applyTheme(opt.id)}
                    className={`flex flex-col justify-between gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--rw-accent)] bg-[var(--rw-accent-glow)]'
                        : 'border-[var(--rw-border)] bg-[var(--rw-surface-sub)] hover:border-[var(--rw-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--rw-border)] bg-[var(--rw-surface)] px-1.5 py-1">
                        <span
                          className="h-3 w-3 rounded-sm border border-[var(--rw-border-strong)]"
                          style={{ backgroundColor: opt.swatchCanvas }}
                        />
                        <span
                          className="h-3 w-3 rounded-sm"
                          style={{ backgroundColor: opt.swatchPrimary }}
                        />
                        <span
                          className="h-3 w-3 rounded-sm"
                          style={{ backgroundColor: opt.swatchSecondary }}
                        />
                      </span>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--rw-accent-soft)] whitespace-nowrap">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.profile.themeActiveLabel}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-[var(--rw-text-muted)] whitespace-nowrap">
                          {modeLabel}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-[var(--rw-text)] leading-snug">
                      {opt.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Collection Portfolio & Water Impact Timeline */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--rw-text)]">
                {t.profile.portfolioTitle}
              </h2>
              <p className="mt-1 text-xs text-[var(--rw-text-muted)]">
                {t.profile.portfolioSubtitle}
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[var(--rw-accent-soft)]">
              {history.length} {history.length === 1 ? t.profile.savedSiteSingular : t.profile.savedSitePlural}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
              <p className="text-[11px] text-[var(--rw-text-muted)]">{t.profile.combinedPotential}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rw-accent-soft)]">
                {Math.round(portfolioStats.totalUsableL).toLocaleString()} L
              </p>
            </div>
            <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
              <p className="text-[11px] text-[var(--rw-text-muted)]">{t.profile.totalRoof}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rw-text)]">
                {Math.round(portfolioStats.totalRoofM2).toLocaleString()} m²
              </p>
            </div>
            <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
              <p className="text-[11px] text-[var(--rw-text-muted)]">{t.profile.combinedSavings}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rw-secondary-soft)]">
                ${Math.round(portfolioStats.totalEstSavings).toLocaleString()}/yr
              </p>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] p-6 text-center text-xs text-[var(--rw-text-muted)]">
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
                      <span className="font-medium text-[var(--rw-text)] truncate max-w-[60%]">
                        {item.location_name}
                        <span className="text-[var(--rw-text-muted)] font-normal">
                          {' '}· {new Date(item.created_at).toLocaleDateString()}
                        </span>
                      </span>
                      <span className="font-mono-tabular font-semibold text-[var(--rw-accent-soft)]">
                        {Math.round(Number(item.usable_collection_l)).toLocaleString()} L/yr
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--rw-track)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${barWidth}%`,
                          background: 'linear-gradient(90deg, var(--rw-secondary), var(--rw-accent))',
                        }}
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
      <section className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--rw-text)]">
              {t.profile.historyTitle}
            </h2>
            <p className="mt-1 text-xs text-[var(--rw-text-muted)]">
              {t.profile.historySubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3 py-1.5 text-xs text-[var(--rw-text)] hover:border-[var(--rw-accent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.common.refresh}
          </button>
        </div>

        {historyLoading ? (
          <div className="space-y-3">
            <div className="h-14 rounded-lg bg-[var(--rw-skeleton)]" />
            <div className="h-14 rounded-lg bg-[var(--rw-skeleton)]" />
          </div>
        ) : historyError ? (
          <div className="flex items-center justify-between rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] p-4 text-xs text-[var(--rw-err-text)]">
            <span>{historyError}</span>
            <button type="button" onClick={loadAllData} className="font-semibold underline">
              {t.common.retry}
            </button>
          </div>
        ) : history.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] p-8 text-center space-y-3">
            <p className="text-sm text-[var(--rw-text-body)]">{t.profile.emptyHistory}</p>
            <Link
              to="/calculator"
              className="inline-flex items-center justify-center rounded-lg bg-[var(--rw-accent)] px-4 py-2 text-xs font-semibold text-[var(--rw-accent-ink)] hover:bg-[var(--rw-accent-hover)]"
            >
              {t.profile.runFirstBtn}
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[var(--rw-border)]">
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
                      <h3 className="text-sm font-semibold text-[var(--rw-text)]">{item.location_name}</h3>
                      <span className="text-xs text-[var(--rw-text-muted)]">·</span>
                      <span className="font-mono-tabular text-xs text-[var(--rw-text-muted)]">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--rw-text-muted)]">
                      <span>{item.rainfall_period}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{item.annual_rainfall_mm} mm</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.roof_area_m2} m² {matLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-[var(--rw-accent-soft)] font-medium">
                        {Math.round(Number(item.usable_collection_l)).toLocaleString()} {t.profile.usableSuffix}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-[var(--rw-secondary-soft)] font-medium">
                        {item.recommended_tank_l.toLocaleString()} {t.profile.tankSuffix}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/calculator', { state: { snapshot: item } })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3 py-1.5 text-xs font-medium text-[var(--rw-text)] hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t.profile.openSnapshot}
                    </button>
                    <button
                      type="button"
                      disabled={deletingCalcId === item.id}
                      onClick={() => handleDeleteCalc(item.id)}
                      aria-label={`${t.common.remove} ${item.location_name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-1.5 text-xs text-[var(--rw-err-text)] hover:opacity-90 whitespace-nowrap disabled:opacity-50"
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
