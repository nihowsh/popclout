-- ============================================================================
-- POPCLOUT — Schema v2: Roles, Creator Management, Logs
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================================

-- ── 1. Add role column to profiles ──────────────────────────────────────────
-- Roles: 'user' (default), 'admin', 'owner'
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user'
  CHECK (role IN ('user', 'admin', 'owner'));

-- ── 2. Creators table ───────────────────────────────────────────────────────
-- Stores all creators that admins add. Replaces the hardcoded JS array.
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

  -- Social links (clickable on creator page)
  social_youtube TEXT,
  social_instagram TEXT,
  social_tiktok TEXT,
  social_twitch TEXT,
  social_spotify TEXT,

  -- API IDs for data fetching
  api_ids JSONB DEFAULT '{}',

  -- Platform follower data (seed)
  platforms JSONB DEFAULT '{}',
  total_followers BIGINT DEFAULT 0,

  -- Metadata
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── 3. Logs table ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('buy', 'sell', 'account', 'admin', 'system')),
  user_id UUID REFERENCES profiles(id),
  action TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast log queries by type
CREATE INDEX IF NOT EXISTS idx_logs_type ON logs(type);
CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_user_id ON logs(user_id);

-- ── 4. RLS Policies ─────────────────────────────────────────────────────────

-- Creators: everyone can read, only admin/owner can write
ALTER TABLE creators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read creators" ON creators;
CREATE POLICY "Anyone can read creators" ON creators
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can insert creators" ON creators;
CREATE POLICY "Admins can insert creators" ON creators
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'owner'))
  );

DROP POLICY IF EXISTS "Admins can update creators" ON creators;
CREATE POLICY "Admins can update creators" ON creators
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'owner'))
  );

DROP POLICY IF EXISTS "Admins can delete creators" ON creators;
CREATE POLICY "Admins can delete creators" ON creators
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'owner'))
  );

-- Logs: only admin/owner can read, system can insert
ALTER TABLE logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read logs" ON logs;
CREATE POLICY "Admins can read logs" ON logs
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'owner'))
  );

DROP POLICY IF EXISTS "Authenticated users can insert logs" ON logs;
CREATE POLICY "Authenticated users can insert logs" ON logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Profiles: users can read own, admin/owner can read all
DROP POLICY IF EXISTS "Users can read own profile" ON profiles;
CREATE POLICY "Users can read own profile" ON profiles
  FOR SELECT USING (
    id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner'))
  );

-- ── 5. Functions ─────────────────────────────────────────────────────────────

-- Function: Set user role (owner only)
CREATE OR REPLACE FUNCTION set_user_role(target_user_id UUID, new_role TEXT)
RETURNS VOID AS $$
BEGIN
  -- Only owner can change roles
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'owner') THEN
    RAISE EXCEPTION 'Only the owner can change user roles';
  END IF;

  -- Cannot change the owner's own role
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot change your own role';
  END IF;

  -- Validate role
  IF new_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Invalid role. Use "user" or "admin"';
  END IF;

  UPDATE profiles SET role = new_role WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Log action
CREATE OR REPLACE FUNCTION log_action(
  p_type TEXT,
  p_action TEXT,
  p_details JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
  log_id UUID;
BEGIN
  INSERT INTO logs (type, user_id, action, details)
  VALUES (p_type, auth.uid(), p_action, p_details)
  RETURNING id INTO log_id;

  RETURN log_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ── 6. Update profile trigger to log account creation ────────────────────────
-- (assumes the existing handle_new_user trigger already creates profiles)

CREATE OR REPLACE FUNCTION log_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO logs (type, user_id, action, details)
  VALUES ('account', NEW.id, 'signup', jsonb_build_object(
    'username', NEW.username,
    'email', NEW.id::text
  ));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_profile_created_log ON profiles;
CREATE TRIGGER on_profile_created_log
  AFTER INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION log_new_user();

-- ── 7. Set initial balance to 1000 (update existing default) ─────────────────
ALTER TABLE profiles ALTER COLUMN balance SET DEFAULT 1000;

-- ── 8. Set owner account ────────────────────────────────────────────────────
-- Sets xakky.plays@gmail.com (username: architect) as the platform owner
-- This uses a subquery to find the user by email in auth.users
UPDATE profiles SET role = 'owner'
WHERE id = (SELECT id FROM auth.users WHERE email = 'xakky.plays@gmail.com');

-- ============================================================================
-- DONE. Run this once in Supabase SQL Editor.
-- Owner: xakky.plays@gmail.com (architect)
-- ============================================================================
