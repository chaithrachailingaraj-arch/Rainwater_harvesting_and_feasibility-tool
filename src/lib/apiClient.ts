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

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function apiFetch<T>(path: string, options: RequestInit = {}, requireAuth = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (requireAuth) {
    const token = await getAccessToken();
    if (!token) {
      throw new Error('You must be signed in to perform this action.');
    }
    headers.Authorization = `Bearer ${token}`;
  } else {
    const token = await getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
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

export async function lookupHistoricalRainfall(
  lat: number,
  lon: number,
  year?: number,
): Promise<HistoricalRainfallResponse> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  if (year) params.set('year', String(year));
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
    // If saving was explicitly requested, surface the backend/auth error clearly
    if (saveToAccount) {
      throw err;
    }
    // Otherwise fall back to deterministic client-side engineering calculation so manual mode stays usable offline
    const localResult = validateAndCalculate(input);
    return { calculation: localResult, saved: false, offlineFallback: true };
  }
}

export async function fetchProfile(): Promise<UserProfileRecord> {
  if (API_BASE) {
    const data = await apiFetch<{ profile: UserProfileRecord }>('/api/profile', {}, true);
    return data.profile;
  }
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data as UserProfileRecord;

  return {
    id: user.id,
    full_name: (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || 'Rainwise User',
    email: user.email || '',
    location_name: '',
    household_size: 3,
    water_tariff_per_kl: 2.5,
  };
}

export async function updateProfile(
  patch: Pick<UserProfileRecord, 'full_name' | 'location_name' | 'household_size' | 'water_tariff_per_kl'>,
): Promise<UserProfileRecord> {
  if (API_BASE) {
    const data = await apiFetch<{ profile: UserProfileRecord }>(
      '/api/profile',
      { method: 'PUT', body: JSON.stringify(patch) },
      true,
    );
    return data.profile;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');

  const { data, error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      email: user.email || '',
      ...patch,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as UserProfileRecord;
}

export async function fetchCalculationHistory(): Promise<SavedCalculationRecord[]> {
  if (API_BASE) {
    const data = await apiFetch<{ calculations: SavedCalculationRecord[] }>('/api/calculations', {}, true);
    return data.calculations;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('calculations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data || []) as SavedCalculationRecord[];
}

export async function saveCalculationToSupabase(
  calc: CalculationResult,
): Promise<SavedCalculationRecord> {
  if (API_BASE) {
    const data = await apiFetch<{ record: SavedCalculationRecord }>(
      '/api/calculate',
      { method: 'POST', body: JSON.stringify({ ...calc, save: true }) },
      true,
    );
    return data.record;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Sign in to save calculations to your account.');

  const { data, error } = await supabase
    .from('calculations')
    .insert({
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
      estimated_annual_savings: calc.estimated_annual_savings,
      assumptions: calc.assumptions,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as SavedCalculationRecord;
}

export async function deleteCalculationRecord(id: string): Promise<void> {
  if (API_BASE) {
    await apiFetch(`/api/calculations/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    return;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('calculations').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchReminders(): Promise<MaintenanceReminderRecord[]> {
  if (API_BASE) {
    const data = await apiFetch<{ reminders: MaintenanceReminderRecord[] }>('/api/reminders', {}, true);
    return data.reminders;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('maintenance_reminders')
    .select('*')
    .order('is_completed', { ascending: true })
    .order('next_due_date', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as MaintenanceReminderRecord[];
}

export async function createReminder(input: {
  title: string;
  component_type: 'gutter' | 'first_flush' | 'filter' | 'tank' | 'pump';
  interval_days: number;
  next_due_date: string;
  notes?: string;
}): Promise<MaintenanceReminderRecord> {
  if (API_BASE) {
    const data = await apiFetch<{ reminder: MaintenanceReminderRecord }>(
      '/api/reminders',
      { method: 'POST', body: JSON.stringify(input) },
      true,
    );
    return data.reminder;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error('Not authenticated.');
  const { data, error } = await supabase
    .from('maintenance_reminders')
    .insert({ ...input, user_id: user.id, is_completed: false })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as MaintenanceReminderRecord;
}

export async function toggleReminderComplete(id: string, isCompleted: boolean): Promise<MaintenanceReminderRecord> {
  if (API_BASE) {
    const data = await apiFetch<{ reminder: MaintenanceReminderRecord }>(
      `/api/reminders/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ is_completed: isCompleted }) },
      true,
    );
    return data.reminder;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('maintenance_reminders')
    .update({
      is_completed: isCompleted,
      completed_at: isCompleted ? new Date().toISOString() : null,
    })
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as MaintenanceReminderRecord;
}

export async function deleteReminderRecord(id: string): Promise<void> {
  if (API_BASE) {
    await apiFetch(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    return;
  }
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('maintenance_reminders').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
