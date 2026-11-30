import {
  validateAndCalculate,
  type CalculationInput,
  type CalculationResult,
} from './rainwiseMath';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/$/, '');

export interface GeocodedPlace {
  id: number | string;
  name: string;
  admin1: string;
  country: string;
  display_name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface HistoricalRainfallResponse {
  latitude: number;
  longitude: number;
  year: number;
  start_year?: number;
  end_year?: number;
  years_observed?: number;
  is_multi_year_average?: boolean;
  start_date: string;
  end_date: string;
  period_label: string;
  source: string;
  units: 'mm';
  valid_days: number;
  monthly_rainfall_mm: number[];
  annual_rainfall_mm: number;
}

export interface UserProfileRecord {
  id: string;
  full_name: string;
  email: string;
  location_name: string;
  household_size: number;
  water_tariff_per_kl: number;
  created_at?: string;
  updated_at?: string;
}

export interface SavedCalculationRecord {
  id: string;
  user_id: string;
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  rainfall_source: string;
  rainfall_period: string;
  rainfall_unit: string;
  is_manual_rainfall: boolean;
  roof_length_m: number;
  roof_width_m: number;
  roof_area_m2: number;
  roof_material: string;
  runoff_coefficient: number;
  system_loss_rate: number;
  annual_rainfall_mm: number;
  monthly_rainfall_mm: number[];
  household_demand_l_day: number;
  gross_collection_l: number;
  usable_collection_l: number;
  avg_daily_collection_l: number;
  recommended_tank_l: number;
  harvesting_method: string;
  indicative_cost: number;
  estimated_annual_savings: number;
  assumptions?: Record<string, string>;
  created_at: string;
}

export interface MaintenanceReminderRecord {
  id: string;
  user_id: string;
  title: string;
  component_type: 'gutter' | 'first_flush' | 'filter' | 'tank' | 'pump';
  interval_days: number;
  next_due_date: string;
  notes: string;
  is_completed: boolean;
  completed_at: string | null;
  created_at: string;
}

function isSupabaseSchemaOrPermissionError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === '42703' ||
    code === '42501' ||
    msg.includes('could not find') ||
    msg.includes('does not exist') ||
    msg.includes('permission denied') ||
    msg.includes('schema cache')
  );
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Calls same-origin `/api/...` served by Express first (preventing cross-origin CORS issues),
 * falling back to `VITE_API_BASE_URL` only if same-origin `/api/*` is unavailable (e.g. static hosting).
 */
async function apiFetch<T>(path: string, options: RequestInit = {}, requireAuth = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const token = await getAccessToken();
  if (requireAuth) {
    if (!token) {
      throw new Error('You must be signed in to perform this action.');
    }
    headers.Authorization = `Bearer ${token}`;
  } else if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let resp: Response;
  try {
    resp = await fetch(path, { ...options, headers });
  } catch {
    if (API_BASE) {
      resp = await fetch(`${API_BASE}${path}`, { ...options, headers });
    } else {
      throw new Error('Network connection failed while reaching the Rainwise API.');
    }
  }

  const contentType = resp.headers.get('content-type') || '';
  if ((resp.status === 404 || !contentType.includes('application/json')) && API_BASE) {
    const remoteResp = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const remoteBody = await remoteResp.json().catch(() => ({}));
    if (!remoteResp.ok) {
      throw new Error((remoteBody as { error?: string }).error || `Request failed with status ${remoteResp.status}`);
    }
    return remoteBody as T;
  }

  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error((body as { error?: string }).error || `Request failed with status ${resp.status}`);
  }
  return body as T;
}

export async function searchLocations(query: string): Promise<GeocodedPlace[]> {
  const data = await apiFetch<{ results: GeocodedPlace[] }>(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
  return data.results;
}

export type RainfallPeriodSelection = '1990-2025' | number;

export async function lookupHistoricalRainfall(
  lat: number,
  lon: number,
  period: RainfallPeriodSelection = '1990-2025',
): Promise<HistoricalRainfallResponse> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  if (period === '1990-2025') {
    params.set('period', '1990-2025');
    params.set('start_year', '1990');
    params.set('end_year', '2025');
  } else {
    params.set('year', String(period));
  }
  return apiFetch<HistoricalRainfallResponse>(`/api/rainfall?${params.toString()}`);
}

export async function runCalculation(
  input: CalculationInput,
  saveToAccount = false,
): Promise<{ calculation: CalculationResult; saved: boolean; offlineFallback: boolean; record?: SavedCalculationRecord }> {
  try {
    const data = await apiFetch<{
      calculation: CalculationResult;
      saved: boolean;
      record?: SavedCalculationRecord;
    }>('/api/calculate', {
      method: 'POST',
      body: JSON.stringify({ ...input, save: saveToAccount }),
    });
    return { ...data, offlineFallback: false };
  } catch (err) {
    if (saveToAccount) {
      throw err;
    }
    const localResult = validateAndCalculate(input);
    return { calculation: localResult, saved: false, offlineFallback: true };
  }
}

export async function fetchProfile(): Promise<UserProfileRecord> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ profile: UserProfileRecord }>('/api/profile', {}, true);
      return data.profile;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData, error: authErr } = await supabase.auth.getUser();
  if (authErr) throw new Error(authErr.message);
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const localKey = `rainwise_profile_${user.id}`;
  const localProfile = readLocalJson<Partial<UserProfileRecord>>(localKey, {});
  const meta = (user.user_metadata || {}) as Record<string, unknown>;

  const fallbackProfile: UserProfileRecord = {
    id: user.id,
    full_name:
      localProfile.full_name ||
      (typeof meta.full_name === 'string' ? meta.full_name : '') ||
      user.email?.split('@')[0] ||
      'Rainwise User',
    email: user.email || '',
    location_name:
      localProfile.location_name ??
      (typeof meta.location_name === 'string' ? meta.location_name : ''),
    household_size:
      localProfile.household_size ??
      (typeof meta.household_size === 'number' ? meta.household_size : 3),
    water_tariff_per_kl:
      localProfile.water_tariff_per_kl ??
      (typeof meta.water_tariff_per_kl === 'number' ? meta.water_tariff_per_kl : 2.5),
  };

  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      return fallbackProfile;
    }
    throw new Error(error.message);
  }
  if (data) return data as UserProfileRecord;
  return fallbackProfile;
}

export async function updateProfile(
  patch: Pick<UserProfileRecord, 'full_name' | 'location_name' | 'household_size' | 'water_tariff_per_kl'>,
): Promise<UserProfileRecord> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ profile: UserProfileRecord }>(
        '/api/profile',
        { method: 'PUT', body: JSON.stringify(patch) },
        true,
      );
      return data.profile;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData, error: authErr } = await supabase.auth.getUser();
  if (authErr) throw new Error(authErr.message);
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const localKey = `rainwise_profile_${user.id}`;
  const fallbackRecord: UserProfileRecord = {
    id: user.id,
    email: user.email || '',
    full_name: patch.full_name,
    location_name: patch.location_name,
    household_size: patch.household_size,
    water_tariff_per_kl: patch.water_tariff_per_kl,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      email: user.email || '',
      ...patch,
    })
    .select()
    .single();

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      writeLocalJson(localKey, fallbackRecord);
      await supabase.auth.updateUser({
        data: {
          full_name: patch.full_name,
          location_name: patch.location_name,
          household_size: patch.household_size,
          water_tariff_per_kl: patch.water_tariff_per_kl,
        },
      });
      return fallbackRecord;
    }
    throw new Error(error.message);
  }

  writeLocalJson(localKey, data);
  return data as UserProfileRecord;
}

export async function fetchCalculationHistory(): Promise<SavedCalculationRecord[]> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ calculations: SavedCalculationRecord[] }>('/api/calculations', {}, true);
      return data.calculations;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const localKey = `rainwise_calculations_${user.id}`;
  const { data, error } = await supabase
    .from('calculations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      return readLocalJson<SavedCalculationRecord[]>(localKey, []);
    }
    throw new Error(error.message);
  }
  return (data || []) as SavedCalculationRecord[];
}

export async function saveCalculationToSupabase(
  calc: CalculationResult,
): Promise<SavedCalculationRecord> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ record: SavedCalculationRecord }>(
        '/api/calculate',
        { method: 'POST', body: JSON.stringify({ ...calc, save: true }) },
        true,
      );
      return data.record;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Sign in to save calculations to your account.');

  const payloadRow = {
    user_id: user.id,
    location_name: calc.location_name,
    latitude: calc.latitude,
    longitude: calc.longitude,
    rainfall_source: calc.rainfall_source,
    rainfall_period: calc.rainfall_period,
    rainfall_unit: calc.rainfall_unit,
    is_manual_rainfall: calc.is_manual_rainfall,
    roof_length_m: calc.roof_length_m,
    roof_width_m: calc.roof_width_m,
    roof_area_m2: calc.roof_area_m2,
    roof_material: calc.roof_material,
    runoff_coefficient: calc.runoff_coefficient,
    system_loss_rate: calc.system_loss_rate,
    annual_rainfall_mm: calc.annual_rainfall_mm,
    monthly_rainfall_mm: calc.monthly_rainfall_mm,
    household_demand_l_day: calc.household_demand_l_day,
    gross_collection_l: calc.gross_collection_l,
    usable_collection_l: calc.usable_collection_l,
    avg_daily_collection_l: calc.avg_daily_collection_l,
    recommended_tank_l: calc.recommended_tank_l,
    harvesting_method: calc.harvesting_method,
    indicative_cost: calc.indicative_cost,
    estimated_annual_savings: calc.annual_tanker_loads_saved,
    assumptions: calc.assumptions,
  };

  const { data, error } = await supabase
    .from('calculations')
    .insert(payloadRow)
    .select()
    .single();

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      const localKey = `rainwise_calculations_${user.id}`;
      const existing = readLocalJson<SavedCalculationRecord[]>(localKey, []);
      const localRecord: SavedCalculationRecord = {
        ...payloadRow,
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `calc-${Date.now()}`,
        created_at: new Date().toISOString(),
      };
      writeLocalJson(localKey, [localRecord, ...existing]);
      return localRecord;
    }
    throw new Error(error.message);
  }
  return data as SavedCalculationRecord;
}

export async function deleteCalculationRecord(id: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      await apiFetch(`/api/calculations/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
      return;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const localKey = `rainwise_calculations_${user.id}`;
  const existingLocal = readLocalJson<SavedCalculationRecord[]>(localKey, []);
  if (existingLocal.some((r) => r.id === id)) {
    writeLocalJson(localKey, existingLocal.filter((r) => r.id !== id));
  }

  const { error } = await supabase.from('calculations').delete().eq('id', id);
  if (error && !isSupabaseSchemaOrPermissionError(error)) {
    throw new Error(error.message);
  }
}

export async function fetchReminders(): Promise<MaintenanceReminderRecord[]> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ reminders: MaintenanceReminderRecord[] }>('/api/reminders', {}, true);
      return data.reminders;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const localKey = `rainwise_reminders_${user.id}`;
  const { data, error } = await supabase
    .from('maintenance_reminders')
    .select('*')
    .order('is_completed', { ascending: true })
    .order('next_due_date', { ascending: true });

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      return readLocalJson<MaintenanceReminderRecord[]>(localKey, []);
    }
    throw new Error(error.message);
  }
  return (data || []) as MaintenanceReminderRecord[];
}

export async function createReminder(input: {
  title: string;
  component_type: 'gutter' | 'first_flush' | 'filter' | 'tank' | 'pump';
  interval_days: number;
  next_due_date: string;
  notes?: string;
}): Promise<MaintenanceReminderRecord> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ reminder: MaintenanceReminderRecord }>(
        '/api/reminders',
        { method: 'POST', body: JSON.stringify(input) },
        true,
      );
      return data.reminder;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const { data, error } = await supabase
    .from('maintenance_reminders')
    .insert({ ...input, user_id: user.id, is_completed: false })
    .select()
    .single();

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      const localKey = `rainwise_reminders_${user.id}`;
      const existing = readLocalJson<MaintenanceReminderRecord[]>(localKey, []);
      const localItem: MaintenanceReminderRecord = {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `rem-${Date.now()}`,
        user_id: user.id,
        title: input.title,
        component_type: input.component_type,
        interval_days: input.interval_days,
        next_due_date: input.next_due_date,
        notes: input.notes || '',
        is_completed: false,
        completed_at: null,
        created_at: new Date().toISOString(),
      };
      writeLocalJson(localKey, [localItem, ...existing]);
      return localItem;
    }
    throw new Error(error.message);
  }
  return data as MaintenanceReminderRecord;
}

export async function toggleReminderComplete(id: string, isCompleted: boolean): Promise<MaintenanceReminderRecord> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      const data = await apiFetch<{ reminder: MaintenanceReminderRecord }>(
        `/api/reminders/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify({ is_completed: isCompleted }) },
        true,
      );
      return data.reminder;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('maintenance_reminders')
    .update({
      is_completed: isCompleted,
      completed_at: isCompleted ? nowIso : null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      const localKey = `rainwise_reminders_${user.id}`;
      const existing = readLocalJson<MaintenanceReminderRecord[]>(localKey, []);
      let updatedItem: MaintenanceReminderRecord | undefined;
      const next = existing.map((r) => {
        if (r.id === id) {
          updatedItem = { ...r, is_completed: isCompleted, completed_at: isCompleted ? nowIso : null };
          return updatedItem;
        }
        return r;
      });
      writeLocalJson(localKey, next);
      if (updatedItem) return updatedItem;
    }
    throw new Error(error.message);
  }
  return data as MaintenanceReminderRecord;
}

export async function rescheduleReminderRecord(
  id: string,
  nextDueDate: string,
): Promise<MaintenanceReminderRecord | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('maintenance_reminders')
    .update({
      next_due_date: nextDueDate,
      is_completed: false,
      completed_at: nowIso,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    if (isSupabaseSchemaOrPermissionError(error)) {
      const localKey = `rainwise_reminders_${user.id}`;
      const existing = readLocalJson<MaintenanceReminderRecord[]>(localKey, []);
      let updatedItem: MaintenanceReminderRecord | null = null;
      const next = existing.map((r) => {
        if (r.id === id) {
          updatedItem = { ...r, next_due_date: nextDueDate, is_completed: false, completed_at: nowIso };
          return updatedItem;
        }
        return r;
      });
      writeLocalJson(localKey, next);
      return updatedItem;
    }
    throw new Error(error.message);
  }
  return data as MaintenanceReminderRecord;
}

export async function deleteReminderRecord(id: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    if (API_BASE) {
      await apiFetch(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
      return;
    }
    throw new Error('Supabase is not configured.');
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const localKey = `rainwise_reminders_${user.id}`;
  const existing = readLocalJson<MaintenanceReminderRecord[]>(localKey, []);
  if (existing.some((r) => r.id === id)) {
    writeLocalJson(localKey, existing.filter((r) => r.id !== id));
  }

  const { error } = await supabase.from('maintenance_reminders').delete().eq('id', id);
  if (error && !isSupabaseSchemaOrPermissionError(error)) {
    throw new Error(error.message);
  }
}
