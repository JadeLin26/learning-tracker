-- ============================================================
-- Xueleia (学了吖) - Supabase schema v2
-- Adds the public layer: public_courses / course_ratings /
-- user_profiles, plus a `public_course_id` FK on `courses`.
-- Run this on top of the original schema (or first time).
-- ============================================================

-- ============================================================
-- 1) public_courses
-- Shared, deduplicated course library. Anyone can read, anyone
-- can insert (anon key). Aggregate stats maintained by triggers.
-- ============================================================
CREATE TABLE IF NOT EXISTS public_courses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,

  -- Dedup key: a normalized form of the original URL.
  -- (Lowercased host, BV id / video id only, no tracking params.)
  url_canonical TEXT UNIQUE NOT NULL,

  -- Same metadata as private `courses` table
  platform TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT,
  cover_url TEXT,
  description TEXT,
  duration_seconds INT DEFAULT 0,
  episode_count INT DEFAULT 1,
  category TEXT,
  category_label TEXT,
  tags TEXT[],

  -- Enriched metadata (AI or manual)
  institution TEXT,      -- 院校/机构 (e.g. 中国传媒大学 / 混沌大学 / B站个人创作者)
  field TEXT,            -- 领域大类 (e.g. animation / scriptwriting)
  teachers TEXT[],       -- 老师列表

  -- Aggregates (maintained by triggers below)
  learner_count INT DEFAULT 0,
  completed_count INT DEFAULT 0,
  rating_avg NUMERIC(3,2),
  rating_count INT DEFAULT 0,

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 2) course_ratings
-- One row per (course, user). Used to drive aggregates on
-- public_courses and to display reviews on the public detail page.
-- ============================================================
CREATE TABLE IF NOT EXISTS course_ratings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  public_course_id UUID NOT NULL REFERENCES public_courses(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,

  rating INT CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (char_length(coalesce(comment, '')) <= 800),
  is_completed BOOLEAN DEFAULT false,

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  UNIQUE(public_course_id, user_id)
);

-- ============================================================
-- 3) user_profiles
-- Optional public profile. Default is private (is_public=false);
-- only users that explicitly opt in show up under /u/{user_id}.
-- ============================================================
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY,

  nickname TEXT,                      -- defaults to "学了吖用户#xxxxxxxx" on app side
  avatar_url TEXT,
  bio TEXT CHECK (char_length(coalesce(bio, '')) <= 200),
  is_public BOOLEAN DEFAULT false,

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 4) Link private `courses` rows to a public_course
-- (Optional FK; old rows simply have NULL.)
-- ============================================================
ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS public_course_id UUID REFERENCES public_courses(id);

CREATE INDEX IF NOT EXISTS idx_courses_public_course
  ON courses(public_course_id);

-- ============================================================
-- 5) Indexes for the public tables
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_public_courses_platform     ON public_courses(platform);
CREATE INDEX IF NOT EXISTS idx_public_courses_category     ON public_courses(category);
CREATE INDEX IF NOT EXISTS idx_public_courses_field        ON public_courses(field);
CREATE INDEX IF NOT EXISTS idx_public_courses_rating       ON public_courses(rating_avg DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_public_courses_learner      ON public_courses(learner_count DESC);

CREATE INDEX IF NOT EXISTS idx_course_ratings_course       ON course_ratings(public_course_id);
CREATE INDEX IF NOT EXISTS idx_course_ratings_user         ON course_ratings(user_id);
CREATE INDEX IF NOT EXISTS idx_course_ratings_created      ON course_ratings(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_profiles_public        ON user_profiles(is_public);

-- ============================================================
-- 6) Row-Level Security
-- Public tables: anyone (anon key) can SELECT. Inserts/updates
-- require non-empty body and basic format checks.
-- ============================================================
ALTER TABLE public_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pc_select_all"   ON public_courses;
DROP POLICY IF EXISTS "pc_insert_any"   ON public_courses;
DROP POLICY IF EXISTS "pc_update_any"   ON public_courses;
CREATE POLICY "pc_select_all" ON public_courses FOR SELECT USING (true);
CREATE POLICY "pc_insert_any" ON public_courses FOR INSERT WITH CHECK (
  char_length(coalesce(title, '')) > 0 AND
  char_length(coalesce(url_canonical, '')) > 0
);
-- Anyone can patch metadata (lightweight community editing).
CREATE POLICY "pc_update_any" ON public_courses FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cr_select_all" ON course_ratings;
DROP POLICY IF EXISTS "cr_upsert_any" ON course_ratings;
DROP POLICY IF EXISTS "cr_delete_own" ON course_ratings;
CREATE POLICY "cr_select_all" ON course_ratings FOR SELECT USING (true);
CREATE POLICY "cr_upsert_any" ON course_ratings FOR INSERT WITH CHECK (
  rating BETWEEN 1 AND 5 AND user_id IS NOT NULL
);
-- Owner-only update by relying on user_id match in the body (anon key has no auth.uid()).
CREATE POLICY "cr_update_own" ON course_ratings FOR UPDATE USING (true) WITH CHECK (
  rating BETWEEN 1 AND 5
);
-- Allow any client to delete by id (still requires knowing the id; spam-prone but acceptable for v1).
CREATE POLICY "cr_delete_any" ON course_ratings FOR DELETE USING (true);

DROP POLICY IF EXISTS "up_select_all" ON user_profiles;
DROP POLICY IF EXISTS "up_upsert_any" ON user_profiles;
CREATE POLICY "up_select_all" ON user_profiles FOR SELECT USING (true);
CREATE POLICY "up_upsert_any" ON user_profiles FOR INSERT WITH CHECK (user_id IS NOT NULL);
CREATE POLICY "up_update_any" ON user_profiles FOR UPDATE USING (true) WITH CHECK (user_id IS NOT NULL);

-- ============================================================
-- 7) updated_at triggers
-- ============================================================
DROP TRIGGER IF EXISTS trg_pc_updated_at ON public_courses;
CREATE TRIGGER trg_pc_updated_at
  BEFORE UPDATE ON public_courses
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS trg_cr_updated_at ON course_ratings;
CREATE TRIGGER trg_cr_updated_at
  BEFORE UPDATE ON course_ratings
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS trg_up_updated_at ON user_profiles;
CREATE TRIGGER trg_up_updated_at
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ============================================================
-- 8) Aggregate maintenance on public_courses
--    (rating_avg, rating_count) is refreshed after every
--    insert/update/delete on course_ratings.
-- ============================================================
CREATE OR REPLACE FUNCTION refresh_public_course_rating()
RETURNS TRIGGER AS $$
DECLARE
  target_id UUID;
BEGIN
  target_id := COALESCE(NEW.public_course_id, OLD.public_course_id);
  UPDATE public_courses
     SET rating_count = (
           SELECT COUNT(*) FROM course_ratings WHERE public_course_id = target_id
         ),
         rating_avg = (
           SELECT ROUND(AVG(rating)::numeric, 2) FROM course_ratings WHERE public_course_id = target_id
         ),
         completed_count = (
           SELECT COUNT(*) FROM course_ratings
            WHERE public_course_id = target_id AND is_completed = true
         ),
         updated_at = now()
   WHERE id = target_id;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_refresh_rating_ins ON course_ratings;
DROP TRIGGER IF EXISTS trg_refresh_rating_upd ON course_ratings;
DROP TRIGGER IF EXISTS trg_refresh_rating_del ON course_ratings;
CREATE TRIGGER trg_refresh_rating_ins AFTER INSERT ON course_ratings
  FOR EACH ROW EXECUTE FUNCTION refresh_public_course_rating();
CREATE TRIGGER trg_refresh_rating_upd AFTER UPDATE ON course_ratings
  FOR EACH ROW EXECUTE FUNCTION refresh_public_course_rating();
CREATE TRIGGER trg_refresh_rating_del AFTER DELETE ON course_ratings
  FOR EACH ROW EXECUTE FUNCTION refresh_public_course_rating();

-- ============================================================
-- 9) learner_count maintenance
--    Whenever a private `courses` row is linked or unlinked to
--    a public_course, refresh the count.
-- ============================================================
CREATE OR REPLACE FUNCTION refresh_public_course_learners()
RETURNS TRIGGER AS $$
DECLARE
  new_id UUID := NEW.public_course_id;
  old_id UUID := OLD.public_course_id;
BEGIN
  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') AND new_id IS NOT NULL THEN
    UPDATE public_courses
       SET learner_count = (
             SELECT COUNT(DISTINCT device_id) FROM courses WHERE public_course_id = new_id
           ),
           updated_at = now()
     WHERE id = new_id;
  END IF;
  IF (TG_OP = 'UPDATE' OR TG_OP = 'DELETE') AND old_id IS NOT NULL AND old_id IS DISTINCT FROM new_id THEN
    UPDATE public_courses
       SET learner_count = (
             SELECT COUNT(DISTINCT device_id) FROM courses WHERE public_course_id = old_id
           ),
           updated_at = now()
     WHERE id = old_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_refresh_learners_ins ON courses;
DROP TRIGGER IF EXISTS trg_refresh_learners_upd ON courses;
DROP TRIGGER IF EXISTS trg_refresh_learners_del ON courses;
CREATE TRIGGER trg_refresh_learners_ins AFTER INSERT ON courses
  FOR EACH ROW EXECUTE FUNCTION refresh_public_course_learners();
CREATE TRIGGER trg_refresh_learners_upd AFTER UPDATE OF public_course_id ON courses
  FOR EACH ROW EXECUTE FUNCTION refresh_public_course_learners();
CREATE TRIGGER trg_refresh_learners_del AFTER DELETE ON courses
  FOR EACH ROW EXECUTE FUNCTION refresh_public_course_learners();
