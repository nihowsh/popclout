-- ============================================================================
-- POPCLOUT — COMPLETE DATABASE SETUP
-- Copy this ENTIRE file into Supabase Dashboard → SQL Editor → Run
-- This is a ONE-TIME setup. Running it again is safe (uses IF NOT EXISTS).
-- ============================================================================


-- ┌─────────────────────────────────────────┐
-- │  1. PROFILES (extends Supabase Auth)    │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  balance NUMERIC(12,2) NOT NULL DEFAULT 1000.00,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Auto-create profile when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, balance, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', 'user_' || LEFT(NEW.id::text, 8)),
    1000.00,
    'user'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ┌─────────────────────────────────────────┐
-- │  2. PORTFOLIOS (user holdings)          │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS public.portfolios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  creator_id TEXT NOT NULL,
  shares NUMERIC(16,8) NOT NULL DEFAULT 0,
  avg_buy_price NUMERIC(12,4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, creator_id)
);

CREATE INDEX IF NOT EXISTS idx_portfolios_user ON public.portfolios(user_id);


-- ┌─────────────────────────────────────────┐
-- │  3. TRANSACTIONS (trade history)        │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  creator_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('BUY', 'SELL')),
  shares NUMERIC(16,8) NOT NULL,
  price NUMERIC(12,4) NOT NULL,
  total NUMERIC(12,4) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_creator ON public.transactions(creator_id);
CREATE INDEX IF NOT EXISTS idx_transactions_time ON public.transactions(created_at DESC);


-- ┌─────────────────────────────────────────┐
-- │  4. ROLE SYSTEM                         │
-- └─────────────────────────────────────────┘
-- Add role column (safe to re-run)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='role') THEN
    ALTER TABLE profiles ADD COLUMN role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin', 'owner'));
  END IF;
END $$;

-- Set default balance to 1000 (in case schema.sql set it to 10000)
ALTER TABLE profiles ALTER COLUMN balance SET DEFAULT 1000;


-- ┌─────────────────────────────────────────┐
-- │  5. CREATORS TABLE (admin-managed)      │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  handle TEXT,
  asset_type TEXT DEFAULT 'creator' CHECK (asset_type IN ('creator', 'artist', 'actor', 'athlete')),
  avatar TEXT,
  banner_gradient TEXT DEFAULT 'from-blue-600 via-cyan-500 to-green-400',
  category TEXT DEFAULT 'Entertainment',
  description TEXT DEFAULT '',
  base_price NUMERIC DEFAULT 10.00,
  growth_rate NUMERIC DEFAULT 0.01,
  verified BOOLEAN DEFAULT true,
  social_youtube TEXT,
  social_instagram TEXT,
  social_tiktok TEXT,
  social_twitch TEXT,
  social_spotify TEXT,
  api_ids JSONB DEFAULT '{}',
  platforms JSONB DEFAULT '{}',
  total_followers BIGINT DEFAULT 0,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);


-- ┌─────────────────────────────────────────┐
-- │  6. LOGS TABLE                          │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('buy', 'sell', 'account', 'admin', 'system')),
  user_id UUID REFERENCES profiles(id),
  action TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_type ON logs(type);
CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_user_id ON logs(user_id);


-- ┌─────────────────────────────────────────┐
-- │  6b. CREATOR SUBMISSIONS (applications) │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS creator_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  submitted_by UUID NOT NULL REFERENCES profiles(id),
  name TEXT NOT NULL,
  handle TEXT,
  asset_type TEXT DEFAULT 'creator' CHECK (asset_type IN ('creator', 'artist', 'actor', 'athlete')),
  category TEXT DEFAULT 'Entertainment',
  description TEXT DEFAULT '',
  base_price NUMERIC DEFAULT 10.00,
  avatar TEXT,
  social_youtube TEXT,
  social_instagram TEXT,
  social_tiktok TEXT,
  social_twitch TEXT,
  social_spotify TEXT,
  reason TEXT DEFAULT '',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied')),
  reviewed_by UUID REFERENCES profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_status ON creator_submissions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON creator_submissions(submitted_by);


-- ┌─────────────────────────────────────────┐
-- │  7. ROW LEVEL SECURITY (RLS)            │
-- └─────────────────────────────────────────┘

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE logs ENABLE ROW LEVEL SECURITY;

-- Profiles: own profile + admins can see all (uses SECURITY DEFINER function to avoid RLS recursion)
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Admins can read all profiles" ON public.profiles
  FOR SELECT USING (public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Portfolios
DROP POLICY IF EXISTS "Users can view own portfolio" ON public.portfolios;
CREATE POLICY "Users can view own portfolio" ON public.portfolios
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own portfolio" ON public.portfolios;
CREATE POLICY "Users can insert own portfolio" ON public.portfolios
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own portfolio" ON public.portfolios;
CREATE POLICY "Users can update own portfolio" ON public.portfolios
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own portfolio" ON public.portfolios;
CREATE POLICY "Users can delete own portfolio" ON public.portfolios
  FOR DELETE USING (auth.uid() = user_id);

-- Transactions
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
CREATE POLICY "Users can view own transactions" ON public.transactions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
CREATE POLICY "Users can insert own transactions" ON public.transactions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Creators: everyone reads, admin/owner writes
DROP POLICY IF EXISTS "Anyone can read creators" ON creators;
CREATE POLICY "Anyone can read creators" ON creators
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can insert creators" ON creators;
CREATE POLICY "Admins can insert creators" ON creators
  FOR INSERT WITH CHECK (public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Admins can update creators" ON creators;
CREATE POLICY "Admins can update creators" ON creators
  FOR UPDATE USING (public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Admins can delete creators" ON creators;
CREATE POLICY "Admins can delete creators" ON creators
  FOR DELETE USING (public.is_admin_or_owner(auth.uid()));

-- Logs: admin/owner read, authenticated insert
DROP POLICY IF EXISTS "Admins can read logs" ON logs;
CREATE POLICY "Admins can read logs" ON logs
  FOR SELECT USING (public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can insert logs" ON logs;
CREATE POLICY "Authenticated users can insert logs" ON logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Creator Submissions
ALTER TABLE creator_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can submit creators" ON creator_submissions;
CREATE POLICY "Users can submit creators" ON creator_submissions
  FOR INSERT WITH CHECK (auth.uid() = submitted_by);

DROP POLICY IF EXISTS "Users can view own submissions" ON creator_submissions;
CREATE POLICY "Users can view own submissions" ON creator_submissions
  FOR SELECT USING (auth.uid() = submitted_by OR public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Admins can update submissions" ON creator_submissions;
CREATE POLICY "Admins can update submissions" ON creator_submissions
  FOR UPDATE USING (public.is_admin_or_owner(auth.uid()));


-- ┌─────────────────────────────────────────┐
-- │  8. FUNCTIONS                           │
-- └─────────────────────────────────────────┘

-- Helper: check if user is admin/owner (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin_or_owner(check_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id = check_user_id AND role IN ('admin', 'owner'));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Get all users (for admin panel — bypasses RLS)
CREATE OR REPLACE FUNCTION public.get_all_users()
RETURNS TABLE(id UUID, username TEXT, role TEXT, balance NUMERIC, created_at TIMESTAMPTZ) AS $$
BEGIN
  IF NOT public.is_admin_or_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT p.id, p.username, p.role, p.balance, p.created_at FROM public.profiles p ORDER BY p.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Atomic trade execution (prevents race conditions)
CREATE OR REPLACE FUNCTION public.execute_trade(
  p_user_id UUID,
  p_creator_id TEXT,
  p_type TEXT,
  p_shares NUMERIC,
  p_price NUMERIC,
  p_total NUMERIC
)
RETURNS JSONB AS $$
DECLARE
  v_balance NUMERIC;
  v_existing RECORD;
  v_new_shares NUMERIC;
  v_new_avg NUMERIC;
BEGIN
  IF auth.uid() != p_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  SELECT balance INTO v_balance FROM public.profiles WHERE id = p_user_id FOR UPDATE;

  IF v_balance IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF p_type = 'BUY' THEN
    IF v_balance < p_total THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
    END IF;

    UPDATE public.profiles SET balance = balance - p_total, updated_at = now() WHERE id = p_user_id;

    SELECT * INTO v_existing FROM public.portfolios WHERE user_id = p_user_id AND creator_id = p_creator_id FOR UPDATE;

    IF v_existing IS NULL THEN
      INSERT INTO public.portfolios (user_id, creator_id, shares, avg_buy_price)
      VALUES (p_user_id, p_creator_id, p_shares, p_price);
    ELSE
      v_new_shares := v_existing.shares + p_shares;
      v_new_avg := (v_existing.shares * v_existing.avg_buy_price + p_total) / v_new_shares;
      UPDATE public.portfolios
        SET shares = v_new_shares, avg_buy_price = v_new_avg, updated_at = now()
        WHERE id = v_existing.id;
    END IF;

  ELSIF p_type = 'SELL' THEN
    SELECT * INTO v_existing FROM public.portfolios WHERE user_id = p_user_id AND creator_id = p_creator_id FOR UPDATE;

    IF v_existing IS NULL OR v_existing.shares < p_shares THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient shares');
    END IF;

    UPDATE public.profiles SET balance = balance + p_total, updated_at = now() WHERE id = p_user_id;

    v_new_shares := v_existing.shares - p_shares;
    IF v_new_shares < 0.00000001 THEN
      DELETE FROM public.portfolios WHERE id = v_existing.id;
    ELSE
      UPDATE public.portfolios SET shares = v_new_shares, updated_at = now() WHERE id = v_existing.id;
    END IF;

  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid trade type');
  END IF;

  INSERT INTO public.transactions (user_id, creator_id, type, shares, price, total)
  VALUES (p_user_id, p_creator_id, p_type, p_shares, p_price, p_total);

  SELECT balance INTO v_balance FROM public.profiles WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_balance,
    'type', p_type,
    'shares', p_shares,
    'price', p_price,
    'total', p_total
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Set user role (owner only)
CREATE OR REPLACE FUNCTION set_user_role(target_user_id UUID, new_role TEXT)
RETURNS VOID AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner') THEN
    RAISE EXCEPTION 'Only the owner can change user roles';
  END IF;
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot change your own role';
  END IF;
  IF new_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Invalid role. Use "user" or "admin"';
  END IF;
  UPDATE profiles SET role = new_role WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Log action helper
CREATE OR REPLACE FUNCTION log_action(p_type TEXT, p_action TEXT, p_details JSONB DEFAULT '{}')
RETURNS UUID AS $$
DECLARE log_id UUID;
BEGIN
  INSERT INTO logs (type, user_id, action, details)
  VALUES (p_type, auth.uid(), p_action, p_details)
  RETURNING id INTO log_id;
  RETURN log_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Auto-log new signups
CREATE OR REPLACE FUNCTION log_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO logs (type, user_id, action, details)
  VALUES ('account', NEW.id, 'signup', jsonb_build_object('username', NEW.username));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_profile_created_log ON profiles;
CREATE TRIGGER on_profile_created_log
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION log_new_user();


-- ┌─────────────────────────────────────────┐
-- │  9. SET OWNER ACCOUNT                   │
-- └─────────────────────────────────────────┘
-- Sets xakky.plays@gmail.com as the platform owner
-- (only works if the account already exists)
UPDATE profiles SET role = 'owner'
WHERE id = (SELECT id FROM auth.users WHERE email = 'xakky.plays@gmail.com');


-- ============================================================================
-- DONE! All tables, functions, policies, and owner account are set up.
-- Your account (xakky.plays@gmail.com) is now the owner.
-- All trades, balances, and portfolios will persist across restarts.
-- ============================================================================
