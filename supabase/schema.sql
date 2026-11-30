-- Rainwise Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Run this script in your Supabase project's SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User Profiles (linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 1 AND 120),
  email text NOT NULL,
  location_name text DEFAULT '',
  household_size integer NOT NULL DEFAULT 3 CHECK (household_size BETWEEN 1 AND 30),
  water_tariff_per_kl numeric(10, 2) NOT NULL DEFAULT 2.50 CHECK (water_tariff_per_kl >= 0 AND water_tariff_per_kl <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Saved Rainwater Harvesting Calculations
CREATE TABLE IF NOT EXISTS public.calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  location_name text NOT NULL CHECK (char_length(trim(location_name)) BETWEEN 1 AND 180),
  latitude double precision,
  longitude double precision,
  rainfall_source text NOT NULL,
  rainfall_period text NOT NULL,
  rainfall_unit text NOT NULL DEFAULT 'mm',
  is_manual_rainfall boolean NOT NULL DEFAULT false,
  roof_length_m numeric(8, 2) NOT NULL CHECK (roof_length_m > 0 AND roof_length_m <= 500),
  roof_width_m numeric(8, 2) NOT NULL CHECK (roof_width_m > 0 AND roof_width_m <= 500),
  roof_area_m2 numeric(12, 2) NOT NULL CHECK (roof_area_m2 > 0),
  roof_material text NOT NULL,
  runoff_coefficient numeric(4, 2) NOT NULL CHECK (runoff_coefficient > 0 AND runoff_coefficient <= 1),
  system_loss_rate numeric(4, 2) NOT NULL DEFAULT 0.15 CHECK (system_loss_rate >= 0 AND system_loss_rate < 1),
  annual_rainfall_mm numeric(10, 2) NOT NULL CHECK (annual_rainfall_mm >= 0 AND annual_rainfall_mm <= 15000),
  monthly_rainfall_mm jsonb NOT NULL,
  household_demand_l_day numeric(10, 2) NOT NULL CHECK (household_demand_l_day >= 0 AND household_demand_l_day <= 100000),
  gross_collection_l numeric(14, 2) NOT NULL CHECK (gross_collection_l >= 0),
  usable_collection_l numeric(14, 2) NOT NULL CHECK (usable_collection_l >= 0),
  avg_daily_collection_l numeric(12, 2) NOT NULL CHECK (avg_daily_collection_l >= 0),
  recommended_tank_l integer NOT NULL CHECK (recommended_tank_l >= 0),
  harvesting_method text NOT NULL,
  indicative_cost numeric(12, 2) NOT NULL CHECK (indicative_cost >= 0),
  estimated_annual_savings numeric(12, 2) NOT NULL CHECK (estimated_annual_savings >= 0),
  assumptions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Maintenance Reminders (Filters, Gutters, First-Flush, Tanks, Pumps)
CREATE TABLE IF NOT EXISTS public.maintenance_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  component_type text NOT NULL CHECK (component_type IN ('gutter', 'first_flush', 'filter', 'tank', 'pump')),
  interval_days integer NOT NULL DEFAULT 90 CHECK (interval_days BETWEEN 1 AND 1825),
  next_due_date date NOT NULL,
  notes text DEFAULT '',
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast owner-scoped queries
CREATE INDEX IF NOT EXISTS idx_calculations_user_created
  ON public.calculations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reminders_user_due
  ON public.maintenance_reminders (user_id, is_completed, next_due_date ASC);

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reminders_updated_at ON public.maintenance_reminders;
CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON public.maintenance_reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable Row-Level Security (RLS) on all user tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_reminders ENABLE ROW LEVEL SECURITY;

-- Profiles RLS Policies (owner-only)
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Calculations RLS Policies (owner-only)
DROP POLICY IF EXISTS "Users can view own calculations" ON public.calculations;
CREATE POLICY "Users can view own calculations"
  ON public.calculations FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own calculations" ON public.calculations;
CREATE POLICY "Users can insert own calculations"
  ON public.calculations FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own calculations" ON public.calculations;
CREATE POLICY "Users can delete own calculations"
  ON public.calculations FOR DELETE
  USING (auth.uid() = user_id);

-- Maintenance Reminders RLS Policies (owner-only)
DROP POLICY IF EXISTS "Users can view own reminders" ON public.maintenance_reminders;
CREATE POLICY "Users can view own reminders"
  ON public.maintenance_reminders FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own reminders" ON public.maintenance_reminders;
CREATE POLICY "Users can insert own reminders"
  ON public.maintenance_reminders FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own reminders" ON public.maintenance_reminders;
CREATE POLICY "Users can update own reminders"
  ON public.maintenance_reminders FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own reminders" ON public.maintenance_reminders;
CREATE POLICY "Users can delete own reminders"
  ON public.maintenance_reminders FOR DELETE
  USING (auth.uid() = user_id);
