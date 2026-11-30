import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  RefreshCw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createReminder,
  deleteReminderRecord,
  fetchReminders,
  toggleReminderComplete,
  type MaintenanceReminderRecord,
} from '../lib/apiClient';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export type ComponentType = 'gutter' | 'first_flush' | 'filter' | 'tank' | 'pump';
export type TaskStatus = 'overdue' | 'due_soon' | 'scheduled' | 'completed';

export interface MaintenanceTask {
  id: string;
  title: string;
  component_type: ComponentType;
  interval_days: number;
  next_due_date: string; // YYYY-MM-DD
  notes: string;
  is_completed: boolean;
  completed_at: string | null;
  last_logged_at?: string | null;
  completion_count?: number;
  created_at: string;
}

const COMPONENT_LABELS: Record<ComponentType, string> = {
  gutter: 'Gutters & Leaf Guards',
  first_flush: 'First-Flush Diverter',
  filter: 'Inlet / Cartridge Filter',
  tank: 'Storage Cistern Tank',
  pump: 'Booster / Submersible Pump',
};

const QUICK_PRESETS: Array<{
  title: string;
  component_type: ComponentType;
  interval_days: number;
  notes: string;
}> = [
  {
    title: 'Clean Gutter',
    component_type: 'gutter',
    interval_days: 90,
    notes: 'Remove leaves, twigs, and sediment along roof eaves and check downspout screens.',
  },
  {
    title: 'Check Filter',
    component_type: 'filter',
    interval_days: 60,
    notes: 'Rinse stainless inlet mesh and inspect cartridge pressure drop.',
  },
  {
    title: 'Drain First-Flush Diverter',
    component_type: 'first_flush',
    interval_days: 30,
    notes: 'Open cleanout cap to purge accumulated roof dust and debris.',
  },
  {
    title: 'Inspect Cistern & Mosquito Mesh',
    component_type: 'tank',
    interval_days: 180,
    notes: 'Verify light-tight tank lid seals, overflow insect screen, and water clarity.',
  },
];

const LOCAL_STORAGE_KEY = 'rainwise_maintenance_schedule_v1';
const NOTIF_LOG_KEY = 'rainwise_maintenance_notified_date_v1';

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function diffDaysFromToday(dueIso: string): number {
  const [ty, tm, td] = todayIso().split('-').map(Number);
  const [dy, dm, dd] = dueIso.split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const dueMs = Date.UTC(dy, dm - 1, dd);
  return Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
}

export function getTaskStatus(task: MaintenanceTask): {
  status: TaskStatus;
  deltaDays: number;
  label: string;
} {
  if (task.is_completed) {
    return { status: 'completed', deltaDays: 0, label: 'Completed' };
  }
  const delta = diffDaysFromToday(task.next_due_date);
  if (delta < 0) {
    return {
      status: 'overdue',
      deltaDays: delta,
      label: `Overdue ${Math.abs(delta)}d`,
    };
  }
  if (delta === 0) {
    return { status: 'due_soon', deltaDays: 0, label: 'Due Today' };
  }
  if (delta <= 7) {
    return { status: 'due_soon', deltaDays: delta, label: `Due in ${delta}d` };
  }
  return { status: 'scheduled', deltaDays: delta, label: `In ${delta}d` };
}

function StatusBadge({ task }: { task: MaintenanceTask }) {
  const info = getTaskStatus(task);

  if (info.status === 'overdue') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/50 bg-rose-950/50 px-2 py-0.5 text-[11px] font-semibold text-rose-200 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3 text-rose-400" aria-hidden="true" />
        <span>{info.label}</span>
      </span>
    );
  }

  if (info.status === 'due_soon') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-950/45 px-2 py-0.5 text-[11px] font-semibold text-amber-200 whitespace-nowrap">
        <Clock className="h-3 w-3 text-amber-400" aria-hidden="true" />
        <span>{info.label}</span>
      </span>
    );
  }

  if (info.status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/35 bg-cyan-950/35 px-2 py-0.5 text-[11px] font-semibold text-cyan-200 whitespace-nowrap">
      <Calendar className="h-3 w-3 text-cyan-400" aria-hidden="true" />
      <span>{info.label}</span>
    </span>
  );
}

function readLocalTasks(): MaintenanceTask[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalTasks(tasks: MaintenanceTask[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors
  }
}

export interface MaintenanceScheduleProps {
  compact?: boolean;
}

export function MaintenanceSchedule({ compact = false }: MaintenanceScheduleProps) {
  const { user } = useAuth();
  const useRemoteSync = Boolean(user && isSupabaseConfigured && supabase);

  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'attention' | 'scheduled' | 'completed'>('all');

  // New Task Form State
  const [title, setTitle] = useState('');
  const [componentType, setComponentType] = useState<ComponentType>('gutter');
  const [intervalDays, setIntervalDays] = useState<number>(90);
  const [nextDueDate, setNextDueDate] = useState<string>(() => addDaysIso(todayIso(), 14));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Browser Notification State
  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    notificationSupported ? window.Notification.permission : 'unsupported',
  );
  const [notifFeedback, setNotifFeedback] = useState('');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    if (useRemoteSync) {
      try {
        const remote = await fetchReminders();
        const mapped: MaintenanceTask[] = remote.map((r: MaintenanceReminderRecord) => ({
          id: r.id,
          title: r.title,
          component_type: r.component_type,
          interval_days: r.interval_days,
          next_due_date: r.next_due_date,
          notes: r.notes || '',
          is_completed: r.is_completed,
          completed_at: r.completed_at,
          created_at: r.created_at,
        }));
        setTasks(mapped);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load maintenance schedule.');
      } finally {
        setLoading(false);
      }
    } else {
      setTasks(readLocalTasks());
      setLoading(false);
    }
  }, [useRemoteSync]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // Persist local tasks when not using remote sync
  useEffect(() => {
    if (!useRemoteSync && !loading) {
      writeLocalTasks(tasks);
    }
  }, [tasks, useRemoteSync, loading]);

  const attentionTasks = useMemo(
    () =>
      tasks.filter((t) => {
        const st = getTaskStatus(t).status;
        return st === 'overdue' || st === 'due_soon';
      }),
    [tasks],
  );

  // Trigger automatic local browser notification once per day for overdue/due-today tasks when granted
  useEffect(() => {
    if (!notificationSupported || notifPermission !== 'granted' || loading) return;
    const dueNow = tasks.filter((t) => {
      if (t.is_completed) return false;
      return diffDaysFromToday(t.next_due_date) <= 0;
    });
    if (dueNow.length === 0) return;

    const today = todayIso();
    try {
      if (localStorage.getItem(NOTIF_LOG_KEY) === today) return;
      const summaryNames = dueNow
        .slice(0, 3)
        .map((t) => t.title)
        .join(', ');
      new window.Notification('Rainwise Maintenance Due', {
        body: `${dueNow.length} rainwater task${dueNow.length > 1 ? 's' : ''} due: ${summaryNames}`,
      });
      localStorage.setItem(NOTIF_LOG_KEY, today);
    } catch {
      // Browser environment may block Notification constructor inside restricted iframes
    }
  }, [tasks, notifPermission, notificationSupported, loading]);

  const handleEnableNotifications = async () => {
    setNotifFeedback('');
    if (!notificationSupported) {
      setNotifFeedback('This browser does not support desktop notifications. Status badges remain active below.');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotifPermission(result);
      if (result === 'granted') {
        try {
          new window.Notification('Rainwise Alerts Enabled', {
            body:
              attentionTasks.length > 0
                ? `${attentionTasks.length} maintenance task(s) need attention.`
                : 'You will receive local reminders when rainwater maintenance tasks come due.',
          });
          setNotifFeedback('Browser notifications enabled.');
        } catch {
          setNotifFeedback('Permission granted, though embedded preview frames may suppress popup alerts.');
        }
      } else if (result === 'denied') {
        setNotifFeedback('Notification permission was denied in browser settings. Status badges remain active.');
      }
    } catch {
      setNotifFeedback('Unable to request notification permission in this context. Status badges remain active.');
    }
  };

  const handleSendDueDigestNotification = () => {
    setNotifFeedback('');
    if (!notificationSupported || notifPermission !== 'granted') {
      setNotifFeedback('Enable browser notifications first to dispatch an alert.');
      return;
    }
    const bodyText =
      attentionTasks.length > 0
        ? attentionTasks
            .slice(0, 3)
            .map((t) => `${t.title} (${getTaskStatus(t).label})`)
            .join(' · ')
        : 'All rainwater harvesting maintenance tasks are up to date.';
    try {
      new window.Notification('Rainwise Maintenance Check', { body: bodyText });
      setNotifFeedback('Local notification dispatched.');
    } catch {
      setNotifFeedback(`Browser popup suppressed in embedded frame — summary: ${bodyText}`);
    }
  };

  const createTaskItem = async (payload: {
    title: string;
    component_type: ComponentType;
    interval_days: number;
    next_due_date: string;
    notes: string;
  }) => {
    if (useRemoteSync) {
      const created = await createReminder(payload);
      setTasks((prev) => [
        {
          id: created.id,
          title: created.title,
          component_type: created.component_type,
          interval_days: created.interval_days,
          next_due_date: created.next_due_date,
          notes: created.notes || '',
          is_completed: created.is_completed,
          completed_at: created.completed_at,
          created_at: created.created_at,
        },
        ...prev,
      ]);
    } else {
      const newTask: MaintenanceTask = {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `task-${Date.now()}`,
        title: payload.title,
        component_type: payload.component_type,
        interval_days: payload.interval_days,
        next_due_date: payload.next_due_date,
        notes: payload.notes,
        is_completed: false,
        completed_at: null,
        last_logged_at: null,
        completion_count: 0,
        created_at: new Date().toISOString(),
      };
      setTasks((prev) => [newTask, ...prev]);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleaned = title.trim();
    if (!cleaned) {
      setFormError('Enter a maintenance task name (e.g., Clean Gutter).');
      return;
    }
    if (!Number.isFinite(intervalDays) || intervalDays < 1 || intervalDays > 1825) {
      setFormError('Recurrence interval must be between 1 and 1825 days.');
      return;
    }
    setSubmitting(true);
    try {
      await createTaskItem({
        title: cleaned,
        component_type: componentType,
        interval_days: intervalDays,
        next_due_date: nextDueDate,
        notes: notes.trim(),
      });
      setTitle('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save maintenance task.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setTitle(preset.title);
    setComponentType(preset.component_type);
    setIntervalDays(preset.interval_days);
    setNextDueDate(addDaysIso(todayIso(), preset.interval_days));
    setNotes(preset.notes);
    setFormError('');
  };

  const handleLogAndRollover = async (task: MaintenanceTask) => {
    const nextDate = addDaysIso(todayIso(), task.interval_days);
    const nowIso = new Date().toISOString();

    if (useRemoteSync && supabase) {
      try {
        const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');
        if (apiBase) {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          const resp = await fetch(`${apiBase}/api/reminders/${encodeURIComponent(task.id)}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ next_due_date: nextDate, is_completed: false }),
          });
          if (!resp.ok) throw new Error('Failed to reschedule recurring task.');
        } else {
          const { error: sbErr } = await supabase
            .from('maintenance_reminders')
            .update({
              next_due_date: nextDate,
              is_completed: false,
              completed_at: nowIso,
            })
            .eq('id', task.id);
          if (sbErr) throw new Error(sbErr.message);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to log completion.');
        return;
      }
    }

    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              next_due_date: nextDate,
              is_completed: false,
              completed_at: nowIso,
              last_logged_at: nowIso,
              completion_count: (t.completion_count || 0) + 1,
            }
          : t,
      ),
    );
  };

  const handleToggleCompleted = async (task: MaintenanceTask) => {
    const nextCompleted = !task.is_completed;
    if (useRemoteSync) {
      try {
        await toggleReminderComplete(task.id, nextCompleted);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to update task status.');
        return;
      }
    }
    const nowIso = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              is_completed: nextCompleted,
              completed_at: nextCompleted ? nowIso : null,
              last_logged_at: nextCompleted ? nowIso : t.last_logged_at,
              completion_count: nextCompleted ? (t.completion_count || 0) + 1 : t.completion_count || 0,
            }
          : t,
      ),
    );
  };

  const handleDeleteTask = async (id: string) => {
    if (useRemoteSync) {
      try {
        await deleteReminderRecord(id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to delete task.');
        return;
      }
    }
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const stats = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let scheduled = 0;
    let completions = 0;
    for (const t of tasks) {
      const st = getTaskStatus(t).status;
      if (st === 'overdue') overdue++;
      else if (st === 'due_soon') dueSoon++;
      else if (st === 'scheduled') scheduled++;
      completions += t.completion_count || (t.completed_at ? 1 : 0);
    }
    return { overdue, dueSoon, scheduled, completions };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => {
      if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1;
      return a.next_due_date.localeCompare(b.next_due_date);
    });
    if (filter === 'all') return sorted;
    if (filter === 'attention') {
      return sorted.filter((t) => {
        const s = getTaskStatus(t).status;
        return s === 'overdue' || s === 'due_soon';
      });
    }
    if (filter === 'scheduled') {
      return sorted.filter((t) => getTaskStatus(t).status === 'scheduled');
    }
    return sorted.filter((t) => t.is_completed);
  }, [tasks, filter]);

  return (
    <section
      aria-label="Maintenance Schedule"
      className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-5 sm:p-6 space-y-6"
    >
      {/* Header & Browser Notification Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-slate-800/80 pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-semibold text-slate-50">
              Maintenance Schedule
            </h2>
            <span className="text-xs text-slate-400">
              · {useRemoteSync ? 'Synced to your account' : 'Saved locally in browser'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-400 max-w-2xl">
            Log recurring rainwater system upkeep like cleaning gutters, checking inlet filters, and draining
            first-flush diverters with status badges and optional local browser notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notifPermission === 'granted' ? (
            <button
              type="button"
              onClick={handleSendDueDigestNotification}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-3 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-950/70 whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5 text-cyan-400" />
              Check Browser Alerts
            </button>
          ) : (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
            >
              {notifPermission === 'denied' || notifPermission === 'unsupported' ? (
                <BellOff className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <Bell className="h-3.5 w-3.5 text-violet-300" />
              )}
              {notifPermission === 'denied' ? 'Alerts Blocked in Browser' : 'Enable Browser Alerts'}
            </button>
          )}
        </div>
      </div>

      {notifFeedback && (
        <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/30 px-3.5 py-2 text-xs text-cyan-200">
          {notifFeedback}
        </div>
      )}

      {/* Summary Strip */}
      {!compact && (
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
            <p className="text-[11px] text-slate-400">Overdue Tasks</p>
            <p className={`mt-1 font-mono-tabular text-xl font-bold ${stats.overdue > 0 ? 'text-rose-300' : 'text-slate-100'}`}>
              {stats.overdue}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
            <p className="text-[11px] text-slate-400">Due Within 7 Days</p>
            <p className={`mt-1 font-mono-tabular text-xl font-bold ${stats.dueSoon > 0 ? 'text-amber-300' : 'text-slate-100'}`}>
              {stats.dueSoon}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
            <p className="text-[11px] text-slate-400">Scheduled</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-cyan-300">{stats.scheduled}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#091124] p-3.5">
            <p className="text-[11px] text-slate-400">Completions Logged</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-violet-300">{stats.completions}</p>
          </div>
        </div>
      )}

      {/* Quick Preset Fillers + Add Task Form */}
      <div className="rounded-lg border border-slate-800 bg-[#091124] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 mr-1">Quick Templates:</span>
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              className="rounded-md border border-slate-700/90 bg-[#0E1730] px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
            >
              + {preset.title}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddSubmit} className="grid gap-3 sm:grid-cols-12 items-end">
          <label className="block sm:col-span-4">
            <span className="block text-xs font-medium text-slate-300 mb-1">Task Name</span>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Clean Gutter"
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
            />
          </label>

          <label className="block sm:col-span-3">
            <span className="block text-xs font-medium text-slate-300 mb-1">System Component</span>
            <select
              value={componentType}
              onChange={(e) => setComponentType(e.target.value as ComponentType)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-400"
            >
              {(Object.keys(COMPONENT_LABELS) as ComponentType[]).map((key) => (
                <option key={key} value={key}>
                  {COMPONENT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="block text-xs font-medium text-slate-300 mb-1">Next Due Date</span>
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2.5 py-2 text-xs font-mono-tabular text-slate-100 focus:border-cyan-400"
            />
          </label>

          <label className="block sm:col-span-1">
            <span className="block text-xs font-medium text-slate-300 mb-1">Every (d)</span>
            <input
              type="number"
              min={1}
              max={1825}
              value={intervalDays}
              onChange={(e) => setIntervalDays(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-2 py-2 text-xs font-mono-tabular text-slate-100 focus:border-cyan-400"
            />
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {submitting ? 'Adding...' : 'Add Task'}
            </button>
          </div>

          <label className="block sm:col-span-12">
            <span className="sr-only">Task Notes (optional)</span>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional checklist notes (e.g., check downspout mesh & flush sediment valve)"
              className="w-full rounded-lg border border-slate-800 bg-[#070D1F] px-3 py-1.5 text-xs text-slate-300 placeholder:text-slate-500 focus:border-cyan-400"
            />
          </label>

          {formError && <p className="sm:col-span-12 text-xs text-rose-300">{formError}</p>}
        </form>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#091124] p-1">
          {[
            { id: 'all', label: `All (${tasks.length})` },
            { id: 'attention', label: `Due & Overdue (${stats.overdue + stats.dueSoon})` },
            { id: 'scheduled', label: `Scheduled (${stats.scheduled})` },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadTasks}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-400/50 whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="space-y-2.5">
          <div className="h-16 rounded-lg bg-slate-800/50" />
          <div className="h-16 rounded-lg bg-slate-800/50" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
          <span>{error}</span>
          <button type="button" onClick={loadTasks} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-700 bg-[#091124] p-7 text-center space-y-2">
          <p className="text-sm text-slate-300">
            {tasks.length === 0
              ? 'No maintenance tasks logged yet.'
              : 'No tasks match the selected filter.'}
          </p>
          <p className="text-xs text-slate-400">
            Use a quick template above like &ldquo;Clean Gutter&rdquo; or &ldquo;Check Filter&rdquo; to start tracking recurring upkeep.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80">
          {filteredTasks.map((task) => (
            <div
              key={task.id}
              className="py-4 first:pt-1 last:pb-1 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCompleted(task)}
                  aria-label={task.is_completed ? `Reopen ${task.title}` : `Mark ${task.title} complete`}
                  className="mt-0.5 text-slate-400 hover:text-cyan-300 shrink-0"
                >
                  {task.is_completed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-500" />
                  )}
                </button>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-sm font-semibold ${
                        task.is_completed ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {task.title}
                    </h3>
                    <StatusBadge task={task} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                    <span>{COMPONENT_LABELS[task.component_type]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">Next due {task.next_due_date}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">Repeats every {task.interval_days}d</span>
                    {(task.completion_count || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-emerald-300">
                          Logged {task.completion_count}×
                        </span>
                      </>
                    )}
                  </div>

                  {task.notes && <p className="text-xs text-slate-400 leading-relaxed">{task.notes}</p>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-8 md:pl-0 shrink-0">
                <button
                  type="button"
                  onClick={() => handleLogAndRollover(task)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/45 bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-100 transition-colors hover:bg-violet-600/35 whitespace-nowrap"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Log Done (+{task.interval_days}d)
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteTask(task.id)}
                  aria-label={`Delete task ${task.title}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#091124] px-2.5 py-1.5 text-xs text-slate-300 hover:border-rose-500/60 hover:text-rose-200 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
