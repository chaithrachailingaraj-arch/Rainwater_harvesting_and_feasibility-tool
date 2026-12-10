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
import { useLanguage } from '../context/LanguageContext';
import {
  createReminder,
  deleteReminderRecord,
  fetchReminders,
  rescheduleReminderRecord,
  toggleReminderComplete,
  type MaintenanceReminderRecord,
} from '../lib/apiClient';
import type { TranslationDict } from '../lib/i18n';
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

const PRESET_DEFS: Array<{ component_type: ComponentType; interval_days: number }> = [
  { component_type: 'gutter', interval_days: 90 },
  { component_type: 'filter', interval_days: 60 },
  { component_type: 'first_flush', interval_days: 30 },
  { component_type: 'tank', interval_days: 180 },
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

export function getTaskStatus(
  task: MaintenanceTask,
  labels?: TranslationDict['maintenance'],
): {
  status: TaskStatus;
  deltaDays: number;
  label: string;
} {
  if (task.is_completed) {
    return { status: 'completed', deltaDays: 0, label: labels?.statusCompleted || 'Completed' };
  }
  const delta = diffDaysFromToday(task.next_due_date);
  if (delta < 0) {
    return {
      status: 'overdue',
      deltaDays: delta,
      label: `${labels?.statusOverduePrefix || 'Overdue'} ${Math.abs(delta)}d`,
    };
  }
  if (delta === 0) {
    return { status: 'due_soon', deltaDays: 0, label: labels?.statusDueToday || 'Due Today' };
  }
  if (delta <= 7) {
    return {
      status: 'due_soon',
      deltaDays: delta,
      label: `${labels?.statusDueInPrefix || 'Due in'} ${delta}d`,
    };
  }
  return {
    status: 'scheduled',
    deltaDays: delta,
    label: `${labels?.statusInPrefix || 'In'} ${delta}d`,
  };
}

function StatusBadge({ task, labels }: { task: MaintenanceTask; labels: TranslationDict['maintenance'] }) {
  const info = getTaskStatus(task, labels);

  if (info.status === 'overdue') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rw-err-text)] whitespace-nowrap">
        <AlertTriangle className="h-3 w-3 text-[var(--rw-err-icon)]" aria-hidden="true" />
        <span>{info.label}</span>
      </span>
    );
  }

  if (info.status === 'due_soon') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rw-warn-border)] bg-[var(--rw-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rw-warn-text)] whitespace-nowrap">
        <Clock className="h-3 w-3 text-[var(--rw-warn-icon)]" aria-hidden="true" />
        <span>{info.label}</span>
      </span>
    );
  }

  if (info.status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rw-ok-border)] bg-[var(--rw-ok-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rw-ok-text)] whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3 text-[var(--rw-ok-icon)]" aria-hidden="true" />
        <span>{info.label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rw-accent-border)] bg-[var(--rw-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rw-accent-soft)] whitespace-nowrap">
      <Calendar className="h-3 w-3 text-[var(--rw-accent-soft)]" aria-hidden="true" />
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
  const { t } = useLanguage();
  const useRemoteSync = Boolean(user && isSupabaseConfigured && supabase);

  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'attention' | 'scheduled' | 'completed'>('all');

  const [title, setTitle] = useState('');
  const [componentType, setComponentType] = useState<ComponentType>('gutter');
  const [intervalDays, setIntervalDays] = useState<number>(90);
  const [nextDueDate, setNextDueDate] = useState<string>(() => addDaysIso(todayIso(), 14));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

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

  useEffect(() => {
    if (!useRemoteSync && !loading) {
      writeLocalTasks(tasks);
    }
  }, [tasks, useRemoteSync, loading]);

  const attentionTasks = useMemo(
    () =>
      tasks.filter((task) => {
        const st = getTaskStatus(task).status;
        return st === 'overdue' || st === 'due_soon';
      }),
    [tasks],
  );

  useEffect(() => {
    if (!notificationSupported || notifPermission !== 'granted' || loading) return;
    const dueNow = tasks.filter((task) => {
      if (task.is_completed) return false;
      return diffDaysFromToday(task.next_due_date) <= 0;
    });
    if (dueNow.length === 0) return;

    const today = todayIso();
    try {
      if (localStorage.getItem(NOTIF_LOG_KEY) === today) return;
      const summaryNames = dueNow
        .slice(0, 3)
        .map((task) => task.title)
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
            .map((task) => `${task.title} (${getTaskStatus(task, t.maintenance).label})`)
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
      setFormError(t.maintenance.formNameError);
      return;
    }
    if (!Number.isFinite(intervalDays) || intervalDays < 1 || intervalDays > 1825) {
      setFormError(t.maintenance.formIntervalError);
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

  const handleApplyPreset = (idx: number) => {
    const def = PRESET_DEFS[idx];
    const copy = t.maintenance.presets[idx];
    setTitle(copy.title);
    setComponentType(def.component_type);
    setIntervalDays(def.interval_days);
    setNextDueDate(addDaysIso(todayIso(), def.interval_days));
    setNotes(copy.notes);
    setFormError('');
  };

  const handleLogAndRollover = async (task: MaintenanceTask) => {
    const nextDate = addDaysIso(todayIso(), task.interval_days);
    const nowIso = new Date().toISOString();

    if (useRemoteSync && supabase) {
      try {
        await rescheduleReminderRecord(task.id, nextDate);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to log completion.');
        return;
      }
    }

    setTasks((prev) =>
      prev.map((item) =>
        item.id === task.id
          ? {
              ...item,
              next_due_date: nextDate,
              is_completed: false,
              completed_at: nowIso,
              last_logged_at: nowIso,
              completion_count: (item.completion_count || 0) + 1,
            }
          : item,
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
      prev.map((item) =>
        item.id === task.id
          ? {
              ...item,
              is_completed: nextCompleted,
              completed_at: nextCompleted ? nowIso : null,
              last_logged_at: nextCompleted ? nowIso : item.last_logged_at,
              completion_count: nextCompleted ? (item.completion_count || 0) + 1 : item.completion_count || 0,
            }
          : item,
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
    setTasks((prev) => prev.filter((item) => item.id !== id));
  };

  const stats = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let scheduled = 0;
    let completions = 0;
    for (const item of tasks) {
      const st = getTaskStatus(item).status;
      if (st === 'overdue') overdue++;
      else if (st === 'due_soon') dueSoon++;
      else if (st === 'scheduled') scheduled++;
      completions += item.completion_count || (item.completed_at ? 1 : 0);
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
      return sorted.filter((item) => {
        const s = getTaskStatus(item).status;
        return s === 'overdue' || s === 'due_soon';
      });
    }
    if (filter === 'scheduled') {
      return sorted.filter((item) => getTaskStatus(item).status === 'scheduled');
    }
    return sorted.filter((item) => item.is_completed);
  }, [tasks, filter]);

  return (
    <section
      aria-label={t.maintenance.title}
      className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 sm:p-6 space-y-6"
    >
      {/* Header & Browser Notification Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-[var(--rw-border)] pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-semibold text-[var(--rw-text)]">
              {t.maintenance.title}
            </h2>
            <span className="text-xs text-[var(--rw-text-muted)]">
              · {useRemoteSync ? t.maintenance.syncedNote : t.maintenance.localNote}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--rw-text-muted)] max-w-2xl">
            {t.maintenance.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notifPermission === 'granted' ? (
            <button
              type="button"
              onClick={handleSendDueDigestNotification}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-accent-border)] bg-[var(--rw-accent-tint)] px-3 py-2 text-xs font-medium text-[var(--rw-accent-soft)] hover:opacity-90 whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5" />
              {t.maintenance.checkAlerts}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3 py-2 text-xs font-medium text-[var(--rw-text)] hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
            >
              {notifPermission === 'denied' || notifPermission === 'unsupported' ? (
                <BellOff className="h-3.5 w-3.5 text-[var(--rw-text-muted)]" />
              ) : (
                <Bell className="h-3.5 w-3.5 text-[var(--rw-secondary-soft)]" />
              )}
              {notifPermission === 'denied' ? t.maintenance.alertsBlocked : t.maintenance.enableAlerts}
            </button>
          )}
        </div>
      </div>

      {notifFeedback && (
        <div className="rounded-lg border border-[var(--rw-accent-border)] bg-[var(--rw-accent-tint)] px-3.5 py-2 text-xs text-[var(--rw-accent-soft)]">
          {notifFeedback}
        </div>
      )}

      {/* Summary Strip */}
      {!compact && (
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
            <p className="text-[11px] text-[var(--rw-text-muted)]">{t.maintenance.statOverdue}</p>
            <p
              className={`mt-1 font-mono-tabular text-xl font-bold ${
                stats.overdue > 0 ? 'text-[var(--rw-err-text)]' : 'text-[var(--rw-text)]'
              }`}
            >
              {stats.overdue}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
            <p className="text-[11px] text-[var(--rw-text-muted)]">{t.maintenance.statDueSoon}</p>
            <p
              className={`mt-1 font-mono-tabular text-xl font-bold ${
                stats.dueSoon > 0 ? 'text-[var(--rw-warn-text)]' : 'text-[var(--rw-text)]'
              }`}
            >
              {stats.dueSoon}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
            <p className="text-[11px] text-[var(--rw-text-muted)]">{t.maintenance.statScheduled}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rw-accent-soft)]">{stats.scheduled}</p>
          </div>
          <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3.5">
            <p className="text-[11px] text-[var(--rw-text-muted)]">{t.maintenance.statCompletions}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rw-secondary-soft)]">{stats.completions}</p>
          </div>
        </div>
      )}

      {/* Quick Preset Fillers + Add Task Form */}
      <div className="rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--rw-text-muted)] mr-1">{t.maintenance.quickTemplates}</span>
          {t.maintenance.presets.map((preset, idx) => (
            <button
              key={preset.title}
              type="button"
              onClick={() => handleApplyPreset(idx)}
              className="rounded-md border border-[var(--rw-border-strong)] bg-[var(--rw-surface)] px-2.5 py-1 text-xs text-[var(--rw-text-body)] transition-colors hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
            >
              + {preset.title}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddSubmit} className="grid gap-3 md:grid-cols-12 items-end">
          <label className="block md:col-span-4">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1">{t.maintenance.taskNameLabel}</span>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.maintenance.taskNamePlaceholder}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-xs text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block md:col-span-3">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1">{t.maintenance.componentLabel}</span>
            <select
              value={componentType}
              onChange={(e) => setComponentType(e.target.value as ComponentType)}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2.5 py-2 text-xs text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
            >
              {(Object.keys(t.maintenance.components) as ComponentType[]).map((key) => (
                <option key={key} value={key}>
                  {t.maintenance.components[key]}
                </option>
              ))}
            </select>
          </label>

          <label className="block md:col-span-3">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1">{t.maintenance.dueDateLabel}</span>
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2.5 py-2 text-xs font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block md:col-span-2">
            <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1">{t.maintenance.intervalLabel}</span>
            <input
              type="number"
              min={1}
              max={1825}
              value={intervalDays}
              onChange={(e) => setIntervalDays(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2.5 py-2 text-xs font-mono-tabular text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <label className="block md:col-span-10">
            <span className="sr-only">{t.maintenance.notesPlaceholder}</span>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.maintenance.notesPlaceholder}
              className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-xs text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none"
            />
          </label>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--rw-accent)] px-3 py-2 text-xs font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)] whitespace-nowrap disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {submitting ? t.maintenance.addingBtn : t.maintenance.addTaskBtn}
            </button>
          </div>

          {formError && <p className="sm:col-span-12 text-xs text-[var(--rw-err-text)]">{formError}</p>}
        </form>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-1">
          {[
            { id: 'all', label: `${t.maintenance.filterAll} (${tasks.length})` },
            { id: 'attention', label: `${t.maintenance.filterAttention} (${stats.overdue + stats.dueSoon})` },
            { id: 'scheduled', label: `${t.maintenance.filterScheduled} (${stats.scheduled})` },
            { id: 'completed', label: t.maintenance.filterCompleted },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[var(--rw-accent-tint)] text-[var(--rw-accent-soft)] border border-[var(--rw-accent-border)] font-semibold'
                  : 'text-[var(--rw-text-muted)] hover:text-[var(--rw-text)] border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadTasks}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-3 py-1.5 text-xs text-[var(--rw-text)] hover:border-[var(--rw-accent)] whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t.common.refresh}
        </button>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="space-y-2.5">
          <div className="h-16 rounded-lg bg-[var(--rw-skeleton)]" />
          <div className="h-16 rounded-lg bg-[var(--rw-skeleton)]" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] p-3.5 text-xs text-[var(--rw-err-text)]">
          <span>{error}</span>
          <button type="button" onClick={loadTasks} className="font-semibold underline">
            {t.common.retry}
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] p-7 text-center space-y-2">
          <p className="text-sm text-[var(--rw-text-body)]">
            {tasks.length === 0 ? t.maintenance.emptyTitle : t.maintenance.emptyFilteredTitle}
          </p>
          <p className="text-xs text-[var(--rw-text-muted)]">
            {t.maintenance.emptyHint}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--rw-border)]">
          {filteredTasks.map((task) => (
            <div
              key={task.id}
              className="py-4 first:pt-1 last:pb-1 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCompleted(task)}
                  aria-label={task.title}
                  className="mt-0.5 text-[var(--rw-text-muted)] hover:text-[var(--rw-accent-soft)] shrink-0"
                >
                  {task.is_completed ? (
                    <CheckCircle2 className="h-5 w-5 text-[var(--rw-ok-icon)]" />
                  ) : (
                    <Circle className="h-5 w-5 text-[var(--rw-text-muted)]" />
                  )}
                </button>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-sm font-semibold ${
                        task.is_completed ? 'line-through text-[var(--rw-text-muted)]' : 'text-[var(--rw-text)]'
                      }`}
                    >
                      {task.title}
                    </h3>
                    <StatusBadge task={task} labels={t.maintenance} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--rw-text-muted)]">
                    <span>{t.maintenance.components[task.component_type]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {t.maintenance.nextDuePrefix} {task.next_due_date}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {t.maintenance.repeatsPrefix} {task.interval_days}d
                    </span>
                    {(task.completion_count || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-[var(--rw-ok-text)]">
                          {t.maintenance.loggedPrefix} {task.completion_count}×
                        </span>
                      </>
                    )}
                  </div>

                  {task.notes && <p className="text-xs text-[var(--rw-text-body)] leading-relaxed">{task.notes}</p>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-8 md:pl-0 shrink-0">
                <button
                  type="button"
                  onClick={() => handleLogAndRollover(task)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rw-secondary-border)] bg-[var(--rw-secondary-tint)] px-3 py-1.5 text-xs font-medium text-[var(--rw-secondary-soft)] transition-colors hover:opacity-90 whitespace-nowrap"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {t.maintenance.logDonePrefix} (+{task.interval_days}d)
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteTask(task.id)}
                  aria-label={`${t.common.remove} ${task.title}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-2.5 py-1.5 text-xs text-[var(--rw-text-body)] hover:border-[var(--rw-err-border)] hover:text-[var(--rw-err-text)] whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.remove}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
