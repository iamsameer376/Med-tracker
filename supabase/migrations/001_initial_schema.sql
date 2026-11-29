-- Simple Medicine & Meal Tracker - Initial Supabase Schema
-- Includes tables: profiles, medicine_schedule, daily_tracking, tracking_settings
-- Enforces Row Level Security (RLS), duplicate protection, indexes, and automatic profile/schedule seeding.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Family Member',
  pin_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Medicine & Meal Schedule table
CREATE TABLE IF NOT EXISTS public.medicine_schedule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('medicine', 'meal')),
  scheduled_time TEXT NOT NULL, -- 'HH:MM' 24h format (e.g. '07:00') or 'After breakfast' / 'After dinner'
  instructions TEXT DEFAULT '',
  meal_dependency TEXT CHECK (meal_dependency IN ('breakfast', 'lunch', 'dinner')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Daily Tracking table
-- Stores independent snapshot fields (activity_name, activity_type, scheduled_time, instructions)
-- so historical records remain intact even if medicine_schedule is edited or deactivated later.
CREATE TABLE IF NOT EXISTS public.daily_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  schedule_id UUID REFERENCES public.medicine_schedule(id) ON DELETE SET NULL,
  activity_name TEXT NOT NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('medicine', 'meal')),
  scheduled_date DATE NOT NULL,
  scheduled_time TEXT NOT NULL,
  instructions TEXT DEFAULT '',
  actual_completion_time TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Upcoming' CHECK (
    status IN ('Upcoming', 'Due', 'Taken', 'Completed', 'Taken Late', 'Completed Late', 'Skipped', 'Missed')
  ),
  delay_minutes INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate records for the same scheduled activity and date
-- Note: PostgreSQL treats NULL schedule_id values as distinct by default, so ON DELETE SET NULL remains safe
-- while PostgREST onConflict(user_id, schedule_id, scheduled_date) matches this unique constraint cleanly.
ALTER TABLE public.daily_tracking
  DROP CONSTRAINT IF EXISTS uq_daily_tracking_user_schedule_date;
ALTER TABLE public.daily_tracking
  ADD CONSTRAINT uq_daily_tracking_user_schedule_date
  UNIQUE (user_id, schedule_id, scheduled_date);

-- 4. Tracking Settings table
CREATE TABLE IF NOT EXISTS public.tracking_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL DEFAULT DATE '2026-11-28',
  duration_days INTEGER NOT NULL DEFAULT 30 CHECK (duration_days BETWEEN 1 AND 365),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  notification_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_medicine_schedule_user_active
  ON public.medicine_schedule (user_id, active, sort_order);

CREATE INDEX IF NOT EXISTS idx_daily_tracking_user_date
  ON public.daily_tracking (user_id, scheduled_date);

CREATE INDEX IF NOT EXISTS idx_daily_tracking_user_status_date
  ON public.daily_tracking (user_id, status, scheduled_date);

-- Updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_medicine_schedule_updated_at ON public.medicine_schedule;
CREATE TRIGGER trg_medicine_schedule_updated_at
  BEFORE UPDATE ON public.medicine_schedule
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_daily_tracking_updated_at ON public.daily_tracking;
CREATE TRIGGER trg_daily_tracking_updated_at
  BEFORE UPDATE ON public.daily_tracking
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tracking_settings_updated_at ON public.tracking_settings;
CREATE TRIGGER trg_tracking_settings_updated_at
  BEFORE UPDATE ON public.tracking_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracking_settings ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own records
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "schedule_select_own" ON public.medicine_schedule
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "schedule_insert_own" ON public.medicine_schedule
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "schedule_update_own" ON public.medicine_schedule
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "schedule_delete_own" ON public.medicine_schedule
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "tracking_select_own" ON public.daily_tracking
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "tracking_insert_own" ON public.daily_tracking
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tracking_update_own" ON public.daily_tracking
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tracking_delete_own" ON public.daily_tracking
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "settings_select_own" ON public.tracking_settings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "settings_insert_own" ON public.tracking_settings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "settings_update_own" ON public.tracking_settings
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Function to seed default profile, exact medicine & meal schedule, and default tracking settings on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', 'Family Member')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.tracking_settings (user_id, start_date, duration_days, timezone, notification_enabled)
  VALUES (NEW.id, DATE '2026-11-28', 30, 'UTC', TRUE)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.medicine_schedule (user_id, medicine_name, activity_type, scheduled_time, instructions, meal_dependency, sort_order, active)
  VALUES
    (NEW.id, 'Thyronorm 25mg', 'medicine', '07:00', '', NULL, 1, TRUE),
    (NEW.id, 'Zentapride SR', 'medicine', '08:00', '', NULL, 2, TRUE),
    (NEW.id, 'Novagel-O Syrup', 'medicine', '08:10', '', NULL, 3, TRUE),
    (NEW.id, 'Breakfast', 'meal', '08:15', '', NULL, 4, TRUE),
    (NEW.id, 'Nexpro HP Kit – Morning 3 Tablets', 'medicine', 'After breakfast', 'After breakfast', 'breakfast', 5, TRUE),
    (NEW.id, 'Novagel-O Syrup', 'medicine', '13:30', '', NULL, 6, TRUE),
    (NEW.id, 'Lunch', 'meal', '13:35', '', NULL, 7, TRUE),
    (NEW.id, 'Vongress 20', 'medicine', '20:00', '', NULL, 8, TRUE),
    (NEW.id, 'Novagel-O Syrup', 'medicine', '20:10', '', NULL, 9, TRUE),
    (NEW.id, 'Dinner', 'meal', '20:15', '', NULL, 10, TRUE),
    (NEW.id, 'Nexpro HP Kit – Evening 3 Tablets', 'medicine', 'After dinner', 'After dinner', 'dinner', 11, TRUE);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
