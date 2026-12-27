CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  interests JSONB NOT NULL DEFAULT '[]'::jsonb,
  experiences JSONB NOT NULL DEFAULT '[]'::jsonb,
  goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profile_change_logs (
  id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  note_text TEXT NOT NULL,
  added JSONB NOT NULL DEFAULT '{"skills":[],"interests":[],"experiences":[],"goals":[]}'::jsonb,
  removed JSONB NOT NULL DEFAULT '{"skills":[],"interests":[],"experiences":[],"goals":[]}'::jsonb,
  extractor_source TEXT NOT NULL DEFAULT 'fallback',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profile_change_logs_student_created
  ON profile_change_logs (student_id, created_at DESC);