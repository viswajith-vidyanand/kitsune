-- LearnSmith 001: the whole app's local state. One SQLite file, no server.
CREATE TABLE IF NOT EXISTS migrations (
  version     INTEGER PRIMARY KEY,
  applied_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id            TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  bytes         INTEGER NOT NULL,
  mime          TEXT NOT NULL,
  status        TEXT NOT NULL,            -- queued | extracting | ready | failed
  needs_ocr     INTEGER NOT NULL DEFAULT 0,
  pages         INTEGER,
  images        INTEGER,
  text_chars    INTEGER,
  error         TEXT,
  source_url    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outlines (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  json       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id          TEXT PRIMARY KEY,
  outline_id  TEXT,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  dsl_json    TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS progress (
  lesson_id  TEXT NOT NULL,
  scene_id   TEXT NOT NULL,
  completed  INTEGER NOT NULL DEFAULT 0,
  quiz_score REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (lesson_id, scene_id)
);

CREATE TABLE IF NOT EXISTS jobs (
  id           TEXT PRIMARY KEY,
  type         TEXT NOT NULL,
  state        TEXT NOT NULL,             -- queued | running | succeeded | failed
  progress_json TEXT NOT NULL DEFAULT '{}',
  result_json  TEXT,
  error        TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  description TEXT NOT NULL,
  body       TEXT NOT NULL,
  enabled    INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- ui-spec §13: the teacher's memory of this learner
CREATE TABLE IF NOT EXISTS learner_mastery (
  user_id   TEXT NOT NULL,
  topic     TEXT NOT NULL,
  mastery   REAL NOT NULL,
  last_seen TEXT NOT NULL,
  PRIMARY KEY (user_id, topic)
);

CREATE TABLE IF NOT EXISTS review_queue (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  topic      TEXT NOT NULL,
  due_at     TEXT NOT NULL,
  origin     TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_memory (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- M2 tutor: chunk store (vectors land beside it via sqlite-vec, Step 11)
CREATE TABLE IF NOT EXISTS chunks (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  seq         INTEGER NOT NULL,
  text        TEXT NOT NULL,
  start_ms    INTEGER,
  end_ms      INTEGER,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_state ON jobs (state);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents (status);
CREATE INDEX IF NOT EXISTS idx_chunks_document ON chunks (document_id, seq);