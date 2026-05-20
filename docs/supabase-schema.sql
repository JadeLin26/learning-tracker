-- Learning Tracker Supabase schema
-- Run this in Supabase SQL editor once before first use.

-- ============================================================
-- Table: courses
-- One row per "course" (a video / multi-part series collected
-- from any video platform).
-- ============================================================
CREATE TABLE IF NOT EXISTS courses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL DEFAULT 'user_default',

  -- Source
  platform TEXT NOT NULL,            -- bilibili | youtube | weibo | xiaohongshu | other
  url TEXT NOT NULL,
  external_id TEXT,                  -- BV id / video id / status id ...

  -- Metadata
  title TEXT NOT NULL,
  author TEXT,                       -- UP / channel / poster
  cover_url TEXT,
  description TEXT,
  duration_seconds INT DEFAULT 0,
  episode_count INT DEFAULT 1,

  -- Learning management
  category TEXT,                     -- 3d-animation / scriptwriting / color-grading ...
  category_label TEXT,               -- localized display label
  tags TEXT[],
  status TEXT NOT NULL DEFAULT 'wishlist',  -- wishlist | learning | done | archived
  priority INT DEFAULT 0,            -- -1 low / 0 normal / 1 high

  -- Progress
  progress_seconds INT DEFAULT 0,
  current_episode INT DEFAULT 1,
  notes TEXT,

  -- Timestamps
  added_at TIMESTAMPTZ DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_watched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- Table: study_sessions
-- One row per study session (e.g. "watched 25 minutes today").
-- Used for time tracking and dashboard analytics.
-- ============================================================
CREATE TABLE IF NOT EXISTS study_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT NOT NULL DEFAULT 'user_default',
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,

  study_day DATE NOT NULL,
  duration_seconds INT NOT NULL,
  progress_before INT,
  progress_after INT,
  episode INT,
  notes TEXT,

  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_courses_device   ON courses(device_id);
CREATE INDEX IF NOT EXISTS idx_courses_status   ON courses(status);
CREATE INDEX IF NOT EXISTS idx_courses_category ON courses(category);
CREATE INDEX IF NOT EXISTS idx_courses_platform ON courses(platform);
CREATE INDEX IF NOT EXISTS idx_sessions_course  ON study_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_sessions_day     ON study_sessions(study_day);
CREATE INDEX IF NOT EXISTS idx_sessions_device  ON study_sessions(device_id);

-- ============================================================
-- Row-Level Security (personal app, allow all from anon key)
-- ============================================================
ALTER TABLE courses         ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_sessions  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all" ON courses;
DROP POLICY IF EXISTS "allow_all" ON study_sessions;

CREATE POLICY "allow_all" ON courses        FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON study_sessions FOR ALL USING (true) WITH CHECK (true);

-- ============================================================
-- updated_at trigger for courses
-- ============================================================
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_courses_updated_at ON courses;
CREATE TRIGGER trg_courses_updated_at
  BEFORE UPDATE ON courses
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
