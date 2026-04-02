-- ============================================================================
-- POPCLOUT — QUICK FIX (paste this in Supabase SQL Editor and click Run)
-- Fixes: data not saving, logs stuck loading, admin permissions
-- ============================================================================

-- 1. Helper function to check admin/owner WITHOUT triggering RLS recursion
CREATE OR REPLACE FUNCTION public.is_admin_or_owner(check_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id = check_user_id AND role IN ('admin', 'owner'));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Fix the BROKEN profiles RLS policy (this was causing infinite recursion!)
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Admins can read all profiles" ON public.profiles
  FOR SELECT USING (public.is_admin_or_owner(auth.uid()));

-- 3. Fix creators policies (same recursion bug)
DROP POLICY IF EXISTS "Admins can insert creators" ON creators;
CREATE POLICY "Admins can insert creators" ON creators
  FOR INSERT WITH CHECK (public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Admins can update creators" ON creators;
CREATE POLICY "Admins can update creators" ON creators
  FOR UPDATE USING (public.is_admin_or_owner(auth.uid()));

DROP POLICY IF EXISTS "Admins can delete creators" ON creators;
CREATE POLICY "Admins can delete creators" ON creators
  FOR DELETE USING (public.is_admin_or_owner(auth.uid()));

-- 4. Fix logs policy (same recursion bug)
DROP POLICY IF EXISTS "Admins can read logs" ON logs;
CREATE POLICY "Admins can read logs" ON logs
  FOR SELECT USING (public.is_admin_or_owner(auth.uid()));

-- 5. Get all users function (for admin panel)
CREATE OR REPLACE FUNCTION public.get_all_users()
RETURNS TABLE(id UUID, username TEXT, role TEXT, balance NUMERIC, created_at TIMESTAMPTZ) AS $$
BEGIN
  IF NOT public.is_admin_or_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT p.id, p.username, p.role, p.balance, p.created_at FROM public.profiles p ORDER BY p.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Make sure your account is owner
UPDATE profiles SET role = 'owner'
WHERE id = (SELECT id FROM auth.users WHERE email = 'xakky.plays@gmail.com');

-- 7. Creator Submissions table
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

-- 8. Creator Submissions RLS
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

-- Done! Refresh your browser and everything should work.
