-- ============================================
-- POPCLOUT — Database Schema
-- Run this in Supabase SQL Editor (Dashboard > SQL Editor > New Query)
-- ============================================

-- ┌─────────────────────────────────────────┐
-- │  1. PROFILES (extends Supabase Auth)    │
-- └─────────────────────────────────────────┘
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  balance NUMERIC(12,2) NOT NULL DEFAULT 10000.00,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Auto-create profile when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, balance)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', 'user_' || LEFT(NEW.id::text, 8)),
    10000.00
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop trigger if exists, then create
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
  creator_id TEXT NOT NULL,           -- matches creator.id from app data
  shares NUMERIC(16,8) NOT NULL DEFAULT 0,
  avg_buy_price NUMERIC(12,4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE(user_id, creator_id)         -- one row per user per creator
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
  price NUMERIC(12,4) NOT NULL,       -- price per share at time of trade
  total NUMERIC(12,4) NOT NULL,       -- total amount (shares * price)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_creator ON public.transactions(creator_id);
CREATE INDEX IF NOT EXISTS idx_transactions_time ON public.transactions(created_at DESC);


-- ┌─────────────────────────────────────────┐
-- │  4. API SECRETS VAULT (server-side)     │
-- └─────────────────────────────────────────┘
-- Store sensitive API keys in a table only accessible via service_role
CREATE TABLE IF NOT EXISTS public.api_secrets (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insert your API secrets (run this once)
INSERT INTO public.api_secrets (key, value) VALUES
  ('SPOTIFY_CLIENT_ID', '57ed7eff020540dc9d8dd4015f3c0cc7'),
  ('SPOTIFY_CLIENT_SECRET', '61b85712b6624e9d9f9d14cdb3bbc057'),
  ('YOUTUBE_API_KEY', 'AIzaSyAbCqMlJyCu8iPsgnuBOdfcEJmm-hYIQsY')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();


-- ============================================
-- ROW LEVEL SECURITY (RLS) — Critical!
-- ============================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_secrets ENABLE ROW LEVEL SECURITY;

-- ── Profiles: users can only read/update their own profile ──
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ── Portfolios: users can only CRUD their own holdings ──
CREATE POLICY "Users can view own portfolio"
  ON public.portfolios FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own portfolio"
  ON public.portfolios FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own portfolio"
  ON public.portfolios FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own portfolio"
  ON public.portfolios FOR DELETE
  USING (auth.uid() = user_id);

-- ── Transactions: users can view/insert their own trades ──
CREATE POLICY "Users can view own transactions"
  ON public.transactions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own transactions"
  ON public.transactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- ── API Secrets: NO public access at all (only service_role can read) ──
CREATE POLICY "No public access to secrets"
  ON public.api_secrets FOR ALL
  USING (false);
  -- Only service_role key bypasses RLS, so secrets are completely hidden from browsers


-- ============================================
-- HELPER FUNCTION: Atomic buy/sell
-- ============================================
-- This runs server-side, preventing race conditions

CREATE OR REPLACE FUNCTION public.execute_trade(
  p_user_id UUID,
  p_creator_id TEXT,
  p_type TEXT,           -- 'BUY' or 'SELL'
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
  -- Verify the calling user matches
  IF auth.uid() != p_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  -- Get current balance
  SELECT balance INTO v_balance FROM public.profiles WHERE id = p_user_id FOR UPDATE;

  IF v_balance IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  IF p_type = 'BUY' THEN
    -- Check sufficient balance
    IF v_balance < p_total THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
    END IF;

    -- Deduct balance
    UPDATE public.profiles SET balance = balance - p_total, updated_at = now() WHERE id = p_user_id;

    -- Upsert portfolio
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
    -- Check sufficient shares
    SELECT * INTO v_existing FROM public.portfolios WHERE user_id = p_user_id AND creator_id = p_creator_id FOR UPDATE;

    IF v_existing IS NULL OR v_existing.shares < p_shares THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient shares');
    END IF;

    -- Add balance
    UPDATE public.profiles SET balance = balance + p_total, updated_at = now() WHERE id = p_user_id;

    -- Update portfolio
    v_new_shares := v_existing.shares - p_shares;
    IF v_new_shares < 0.00000001 THEN
      DELETE FROM public.portfolios WHERE id = v_existing.id;
    ELSE
      UPDATE public.portfolios SET shares = v_new_shares, updated_at = now() WHERE id = v_existing.id;
    END IF;

  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid trade type');
  END IF;

  -- Record transaction
  INSERT INTO public.transactions (user_id, creator_id, type, shares, price, total)
  VALUES (p_user_id, p_creator_id, p_type, p_shares, p_price, p_total);

  -- Return updated balance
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
