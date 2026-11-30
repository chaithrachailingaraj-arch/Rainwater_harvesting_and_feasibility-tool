import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Circle,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createReminder,
  deleteCalculationRecord,
  deleteReminderRecord,
  fetchCalculationHistory,
  fetchProfile,
  fetchReminders,
  toggleReminderComplete,
  updateProfile,
  type MaintenanceReminderRecord,
  type SavedCalculationRecord,
  type UserProfileRecord,
} from '../lib/apiClient';
import { ROOF_MATERIALS, type RoofMaterialKey } from '../lib/rainwiseMath';

const COMPONENT_LABELS: Record<MaintenanceReminderRecord['component_type'], string> = {
  gutter: 'Gutters & Leaf Guards',
  first_flush: 'First-Flush Diverter',
  filter: 'Inlet / Cartridge Filter',
  tank: 'Storage Cistern Tank',
  pump: 'Booster / Submersible Pump',
};

export function ProfilePage() {
  const { user } = useAuth();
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

  // Reminders state
  const [reminders, setReminders] = useState<MaintenanceReminderRecord[]>([]);
  const [remindersLoading, setRemindersLoading] = useState(true);
  const [remindersError, setRemindersError] = useState('');
  const [remTitle, setRemTitle] = useState('');
  const [remComponent, setRemComponent] = useState<MaintenanceReminderRecord['component_type']>('filter');
  const [remInterval, setRemInterval] = useState(90);
  const [remDueDate, setRemDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [remNotes, setRemNotes] = useState('');
  const [remSubmitting, setRemSubmitting] = useState(false);
  const [remFormError, setRemFormError] = useState('');

  const loadAllData = useCallback(async () => {
    setHistoryLoading(true);
    setRemindersLoading(true);
    setHistoryError('');
    setRemindersError('');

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

    try {
      const rems = await fetchReminders();
      setReminders(rems);
    } catch (err) {
      setRemindersError(err instanceof Error ? err.message : 'Unable to load maintenance reminders.');
    } finally {
      setRemindersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setProfileStatus({ type: 'error', msg: 'Name cannot be empty.' });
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
      setProfileStatus({ type: 'success', msg: 'Profile preferences saved.' });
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

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) {
      setRemFormError('Please enter a maintenance task title.');
      return;
    }
    setRemSubmitting(true);
    setRemFormError('');
    try {
      const created = await createReminder({
        title: remTitle.trim(),
        component_type: remComponent,
        interval_days: Number(remInterval),
        next_due_date: remDueDate,
        notes: remNotes.trim(),
      });
      setReminders((prev) => [created, ...prev]);
      setRemTitle('');
      setRemNotes('');
    } catch (err) {
      setRemFormError(err instanceof Error ? err.message : 'Could not create reminder.');
    } finally {
      setRemSubmitting(false);
    }
  };

  const handleToggleReminder = async (rem: MaintenanceReminderRecord) => {
    try {
      const updated = await toggleReminderComplete(rem.id, !rem.is_completed);
      setReminders((prev) => prev.map((r) => (r.id === rem.id ? updated : r)));
    } catch (err) {
      setRemindersError(err instanceof Error ? err.message : 'Failed to update reminder.');
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      await deleteReminderRecord(id);
      setReminders((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setRemindersError(err instanceof Error ? err.message : 'Failed to delete reminder.');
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
            Personal Catchment Portfolio · {profile?.email || user?.email}
          </p>
          <h1 className="font-display text-3xl font-bold text-slate-50">
            {fullName || 'Your Rainwise Profile'}
          </h1>
          <p className="text-sm text-slate-300">
            Manage account defaults, review your saved feasibility snapshots, and schedule system maintenance.
          </p>
        </div>
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
        >
          New Site Calculation
        </Link>
      </div>

      {/* Top Grid: Profile Details Form + Water Collection Portfolio Timeline */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Account & Household Defaults */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Account &amp; Household Defaults
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              These values pre-fill new calculations in your protected dashboard.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</span>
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
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Primary Location</span>
              <input
                type="text"
                maxLength={180}
                value={defaultLocation}
                onChange={(e) => setDefaultLocation(e.target.value)}
                placeholder="e.g., Austin, Texas"
                className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">Household Size</span>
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
                <span className="block text-xs font-medium text-slate-300 mb-1.5">Water Tariff ($/kL)</span>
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
              {profileSaving ? 'Saving Profile...' : 'Save Profile Changes'}
            </button>
          </form>
        </section>

        {/* Distinctive Collection Portfolio & Water Impact Timeline */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Collection Portfolio Timeline
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Aggregated from your saved calculation snapshots (estimated annual usable capacity per site).
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-cyan-300">
              {history.length} saved {history.length === 1 ? 'site' : 'sites'}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
              <p className="text-[11px] text-slate-400">Combined Annual Potential</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-cyan-300">
                {Math.round(portfolioStats.totalUsableL).toLocaleString()} L
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
              <p className="text-[11px] text-slate-400">Total Roof Catchment</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-100">
                {Math.round(portfolioStats.totalRoofM2).toLocaleString()} m²
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
              <p className="text-[11px] text-slate-400">Combined Est. Annual Savings</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-violet-300">
                ${Math.round(portfolioStats.totalEstSavings).toLocaleString()}/yr
              </p>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-700/80 bg-[#091124] p-6 text-center text-xs text-slate-400">
              Save your first feasibility calculation from the Dashboard to populate your personal collection timeline.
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
              Saved Calculation History
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Private to your signed-in account. Open any snapshot to inspect charts or export a PDF report.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-400/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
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
              Retry
            </button>
          </div>
        ) : history.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-700 bg-[#091124] p-8 text-center space-y-3">
            <p className="text-sm text-slate-300">No saved calculation snapshots yet.</p>
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Run Your First Assessment
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {history.map((item) => {
              const matLabel =
                ROOF_MATERIALS[item.roof_material as RoofMaterialKey]?.label || item.roof_material;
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
                        {Math.round(Number(item.usable_collection_l)).toLocaleString()} L/yr usable
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-violet-300">
                        {item.recommended_tank_l.toLocaleString()} L tank
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard', { state: { snapshot: item } })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Snapshot
                    </button>
                    <button
                      type="button"
                      disabled={deletingCalcId === item.id}
                      onClick={() => handleDeleteCalc(item.id)}
                      aria-label={`Delete calculation for ${item.location_name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs text-rose-300 hover:border-rose-500/60 hover:bg-rose-950/30 whitespace-nowrap disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingCalcId === item.id ? 'Removing...' : 'Remove'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Maintenance Reminders Section */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 space-y-6">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-100">
            System Maintenance Reminders
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Schedule recurring inspection reminders for leaf screens, gutters, first-flush diverters, filters, and storage tanks.
          </p>
        </div>

        <form onSubmit={handleCreateReminder} className="grid gap-3 rounded-lg border border-slate-800 bg-[#091124] p-4 sm:grid-cols-12 items-end">
          <label className="block sm:col-span-4">
            <span className="block text-xs font-medium text-slate-300 mb-1">Task Title</span>
            <input
              type="text"
              maxLength={160}
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="e.g., Clean inlet mesh filter"
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
            />
          </label>

          <label className="block sm:col-span-3">
            <span className="block text-xs font-medium text-slate-300 mb-1">Component</span>
            <select
              value={remComponent}
              onChange={(e) => setRemComponent(e.target.value as MaintenanceReminderRecord['component_type'])}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-400"
            >
              {(Object.keys(COMPONENT_LABELS) as Array<MaintenanceReminderRecord['component_type']>).map((key) => (
                <option key={key} value={key}>
                  {COMPONENT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="block text-xs font-medium text-slate-300 mb-1">Due Date</span>
            <input
              type="date"
              value={remDueDate}
              onChange={(e) => setRemDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2.5 py-2 text-xs font-mono-tabular text-slate-100 focus:border-cyan-400"
            />
          </label>

          <label className="block sm:col-span-1">
            <span className="block text-xs font-medium text-slate-300 mb-1">Days</span>
            <input
              type="number"
              min={1}
              max={1825}
              value={remInterval}
              onChange={(e) => setRemInterval(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2 py-2 text-xs font-mono-tabular text-slate-100 focus:border-cyan-400"
            />
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={remSubmitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {remSubmitting ? 'Adding...' : 'Add Reminder'}
            </button>
          </div>

          <label className="block sm:col-span-12">
            <span className="sr-only">Notes (optional)</span>
            <input
              type="text"
              maxLength={400}
              value={remNotes}
              onChange={(e) => setRemNotes(e.target.value)}
              placeholder="Optional checklist notes (e.g., check mosquito mesh seal and flush sediment valve)"
              className="w-full rounded-lg border border-slate-800 bg-[#070D1F] px-3 py-1.5 text-xs text-slate-300 placeholder:text-slate-500 focus:border-cyan-400"
            />
          </label>

          {remFormError && (
            <p className="sm:col-span-12 text-xs text-rose-300">{remFormError}</p>
          )}
        </form>

        {remindersLoading ? (
          <div className="h-20 rounded-lg bg-slate-800/60" />
        ) : remindersError ? (
          <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
            <span>{remindersError}</span>
            <button type="button" onClick={loadAllData} className="font-semibold underline">
              Retry
            </button>
          </div>
        ) : reminders.length === 0 ? (
          <p className="text-xs text-slate-400">
            No maintenance reminders scheduled yet. Add a task above for your gutters, filters, or cistern.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="py-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleReminder(rem)}
                    aria-label={rem.is_completed ? 'Mark reminder incomplete' : 'Mark reminder complete'}
                    className="mt-0.5 text-cyan-400 hover:text-cyan-300"
                  >
                    {rem.is_completed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-500" />
                    )}
                  </button>
                  <div>
                    <p
                      className={`text-sm font-medium ${
                        rem.is_completed ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {rem.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                      <span>{COMPONENT_LABELS[rem.component_type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <Calendar className="h-3 w-3" />
                        Due {rem.next_due_date}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Every {rem.interval_days} days</span>
                    </div>
                    {rem.notes && <p className="mt-1 text-xs text-slate-400">{rem.notes}</p>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteReminder(rem.id)}
                  className="self-end sm:self-center inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#091124] px-2.5 py-1.5 text-xs text-slate-300 hover:border-rose-500/60 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
