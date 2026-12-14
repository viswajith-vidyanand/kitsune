-- 004: flashcards — fact recall, scheduled per PROPOSITION (learnharness flashcards-vision).
--
-- A card is one cue that should bring one proposition to mind. Scheduling state
-- belongs to the proposition group, not the card: a success on one cue isn't
-- proof every cue is strong. Intervals are days (SM-2-derived, deterministic —
-- no scheduler dependency); learning steps reuse the Anki-style 1m/10m ladder.

CREATE TABLE IF NOT EXISTS flashcards (
  id          TEXT PRIMARY KEY,
  lesson_id   TEXT,               -- which classroom it came from
  scene_id    TEXT,               -- the scene that taught it
  topic       TEXT NOT NULL,      -- the proposition / concept being recalled
  question    TEXT NOT NULL,      -- the cue: why would this need to come to mind?
  answer      TEXT NOT NULL,
  state       TEXT NOT NULL DEFAULT 'new',   -- new | learning | review
  due_at      TEXT NOT NULL,      -- ISO — when this cue is next asked
  interval    REAL NOT NULL DEFAULT 0,       -- days (0 while learning)
  ease        REAL NOT NULL DEFAULT 2.5,     -- SM-2 ease factor
  reps        INTEGER NOT NULL DEFAULT 0,
  lapses      INTEGER NOT NULL DEFAULT 0,
  last_grade  TEXT,               -- again | hard | good | easy
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards (due_at);
CREATE INDEX IF NOT EXISTS idx_flashcards_topic ON flashcards (topic);