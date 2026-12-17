/**
 * Engine storage â€” Step 3, engine half.
 *
 * The engine (Node sidecar) and the Rust core share ONE SQLite file
 * (WAL mode, busy_timeout). Migrations are single-sourced from
 * `apps/desktop/src-tauri/migrations/001_init.sql` and applied idempotently by
 * whichever process starts first (CREATE â€¦ IF NOT EXISTS + a migrations row),
 * so the two runtimes can never drift apart.
 */
import Database from "better-sqlite3";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { MIGRATIONS_DIR } from "./paths.js";

/** Ordered migration files â€” forward-only, single-sourced with the Rust core. */
export const MIGRATIONS: { version: number; file: string }[] = [
  { version: 1, file: "001_init.sql" },
  { version: 2, file: "002_documents_text.sql" },
  { version: 3, file: "003_answer_evidence.sql" },
  { version: 4, file: "004_flashcards.sql" }
];

export interface EngineStorage {
  documents: {
    add: (doc: Record<string, unknown>) => void;
    list: () => unknown[];
    get: (id: string) => unknown;
    delete: (id: string) => void;
  };
  jobs: {
    add: (id: string, kind: string) => void;
    /** boot sweep: a job left queued/running by a dead process can never finish
     *  (the Rust core only sweeps when IT restarts, not when just this sidecar
     *  dies). Marks them failed and returns the count. */
    sweepStale: () => number;
    /** `error` is stored on the job row so a failed build carries its reason
     *  (a crashed generation used to be `failed` with error=NULL, silently) */
    update: (id: string, state: string, progress: unknown, result?: unknown, error?: string | null) => void;
    get: (id: string) => unknown;
  };
  lessons: {
    add: (lesson: Record<string, unknown>) => void;
    list: () => unknown[];
    get: (id: string) => unknown;
  };
  progress: {
    set: (
      lessonId: string,
      sceneId: string,
      completed: boolean,
      score?: number | null,
      evidence?: { reasoning?: string | null; confidence?: number | null; correct?: boolean | null } | null
    ) => void;
    get: (lessonId: string) => unknown[];
    all: () => unknown[];
  };
  flashcards: {
    /** insert cards, skipping any whose (lesson, question) already exists;
     *  returns how many rows were actually inserted */
    add: (cards: Record<string, unknown>[]) => number;
    /** the cues due now, oldest-due first — new cards count as due */
    due: (limit?: number) => unknown[];
    list: () => unknown[];
    /** persist one rating's schedule result */
    grade: (id: string, patch: Record<string, unknown>) => void;
    count: () => { total: number; due: number };
  };
  close: () => void;
}

export function defaultDbPath(): string {
  if (process.env.LEARNSMITH_DB) return process.env.LEARNSMITH_DB;
  const appData = process.env.APPDATA ?? process.env.HOME ?? ".";
  return path.join(appData, "dev.kitsune.app", "kitsune.sqlite");
}

export function openDb(dbPath = defaultDbPath()): EngineStorage {
  if (dbPath !== ":memory:") mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  // parity with the Rust core (db.rs sets it): the two writers share ONE file,
  // so they must agree on integrity rules or a future FK behaves differently
  db.pragma("foreign_keys = ON");

  // forward-only migrations, shared SQL with the Rust core.
  // Migration + version row run in ONE transaction: two separate statements
  // meant a crash between them left the schema migrated with no version row,
  // and the next boot then died on "duplicate column name" — permanently.
  for (const m of MIGRATIONS) {
    const applied = (() => {
      try {
        return (db.prepare("SELECT COALESCE(MAX(version),0) AS v FROM migrations").get() as { v: number }).v;
      } catch {
        return 0; // fresh file: no migrations table yet
      }
    })();
    if (applied >= m.version) continue;
    const sql = readFileSync(path.join(MIGRATIONS_DIR, m.file), "utf8");
    const record = () =>
      db.prepare("INSERT OR IGNORE INTO migrations (version, applied_at) VALUES (?, ?)").run(
        m.version,
        new Date().toISOString()
      );
    try {
      const apply = db.transaction(() => {
        db.exec(sql);
        record();
      });
      apply();
    } catch (err) {
      // Heal a DB corrupted by the old non-transactional path (or by the Rust
      // core's own older boot): the change is already there, only the version
      // row was lost. Record it instead of refusing to start.
      const msg = err instanceof Error ? err.message : String(err);
      const already = /duplicate column|already exists/i.test(msg);
      if (!already) throw err;
      record();
    }
  }

  const documents = {
    add: (doc: Record<string, unknown>) =>
      db.prepare(
        `INSERT OR REPLACE INTO documents
         (id, original_name, bytes, mime, status, needs_ocr, text, pages, images, text_chars, error, source_url, created_at, updated_at)
         VALUES (@id, @originalName, @bytes, @mime, @status, @needsOcr, @text, @pages, @images, @textChars, @error, @sourceUrl, @ts, @ts)`
      ).run({
        pages: null,
        images: null,
        text: null,
        textChars: null,
        error: null,
        sourceUrl: null,
        needsOcr: 0,
        ...doc,
        ts: new Date().toISOString()
      }),
    list: (): unknown[] => {
      const rows = db
        .prepare(
          `SELECT id, original_name AS originalName, bytes, mime, status, needs_ocr AS needsOcr,
                  pages, images, text_chars AS textChars, error, source_url AS sourceUrl, created_at AS createdAt
           FROM documents ORDER BY created_at DESC`
        )
        .all() as { needsOcr: number }[];
      return rows.map((r) => ({ ...r, needsOcr: Boolean(r.needsOcr) }));
    },
    get: (id: string) => db.prepare("SELECT * FROM documents WHERE id = ?").get(id),
    delete: (id: string) => db.prepare("DELETE FROM documents WHERE id = ?").run(id)
  };

  const jobs = {
    add: (id: string, kind: string) =>
      db.prepare("INSERT OR IGNORE INTO jobs (id, type, state, progress_json, created_at, updated_at) VALUES (?,?,'queued','{}',?,?)")
        .run(id, kind, new Date().toISOString(), new Date().toISOString()),
    update: (id: string, state: string, progress: unknown, result?: unknown, error?: string | null) => {
      // error is written only when the caller passes it (null included), so a
      // normal state write never wipes the reason a previous attempt failed
      const sql =
        error === undefined
          ? "UPDATE jobs SET state=?, progress_json=?, result_json=?, updated_at=? WHERE id=?"
          : "UPDATE jobs SET state=?, progress_json=?, result_json=?, error=?, updated_at=? WHERE id=?";
      const params: unknown[] = [
        state,
        JSON.stringify(progress ?? {}),
        result === undefined ? null : JSON.stringify(result)
      ];
      if (error !== undefined) params.push(error);
      params.push(new Date().toISOString(), id);
      db.prepare(sql).run(...params);
    },
    get: (id: string) => db.prepare("SELECT * FROM jobs WHERE id = ?").get(id),
    // An engine that crashed leaves its job rows saying "running". Without this,
    // GET /api/jobs/:id reported running/done:false with a freshly computed ETA
    // for a job that would never progress again — until the next full relaunch.
    sweepStale: () => {
      const changed: number = db
        .prepare(
          `UPDATE jobs SET state='failed', error=COALESCE(error, 'engine restarted'), updated_at=? WHERE state IN ('queued','running')`
        )
        .run(new Date().toISOString()).changes;
      return changed;
    }
  };

  const lessons = {
    add: (lesson: Record<string, unknown>) =>
      db.prepare(
        `INSERT OR REPLACE INTO lessons (id, outline_id, title, description, dsl_json, created_at, updated_at)
         VALUES (@id, @outlineId, @title, @description, @dsl, @ts, @ts)`
      ).run({
        outlineId: null,
        description: "",
        ...lesson,
        dsl: JSON.stringify(lesson.dsl ?? {}),
        ts: new Date().toISOString()
      }),
    list: () => db.prepare("SELECT id, title, description, created_at AS createdAt FROM lessons ORDER BY created_at DESC").all(),
    get: (id: string) => {
      const row = db.prepare("SELECT id, title, description, dsl_json, created_at AS createdAt FROM lessons WHERE id = ?").get(id) as
        | { dsl_json: string }
        | undefined;
      if (!row) return undefined;
      // tolerant parse: this file is written by BOTH runtimes, and a corrupt
      // column must not turn every lesson read into a permanent 500
      let dsl: unknown;
      try {
        dsl = JSON.parse(row.dsl_json);
      } catch {
        dsl = { modules: [], corrupt: true };
      }
      return { ...row, dsl };
    }
  };

  const progress = {
    set: (
      lessonId: string,
      sceneId: string,
      completed: boolean,
      score: number | null = null,
      evidence?: { reasoning?: string | null; confidence?: number | null; correct?: boolean | null } | null
    ) =>
      // COALESCE on the evidence columns: a completion POST with no evidence (a
      // slide scene, or the Rust fallback path) used to wipe the previously
      // stored reasoning/confidence/correct, destroying the material the review
      // screen and the knowledge map depend on.
      db.prepare(
        `INSERT INTO progress (lesson_id, scene_id, completed, quiz_score, updated_at, reasoning, confidence, correct)
         VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT (lesson_id, scene_id)
         DO UPDATE SET completed=?, quiz_score=COALESCE(?, progress.quiz_score), updated_at=?,
                       reasoning=COALESCE(?, progress.reasoning),
                       confidence=COALESCE(?, progress.confidence),
                       correct=COALESCE(?, progress.correct)`
      ).run(
        lessonId,
        sceneId,
        completed ? 1 : 0,
        score,
        new Date().toISOString(),
        evidence?.reasoning ?? null,
        evidence?.confidence ?? null,
        evidence?.correct == null ? null : evidence.correct ? 1 : 0,
        completed ? 1 : 0,
        score,
        new Date().toISOString(),
        evidence?.reasoning ?? null,
        evidence?.confidence ?? null,
        evidence?.correct == null ? null : evidence.correct ? 1 : 0
      ),
    get: (lessonId: string) =>
      db.prepare(
        "SELECT scene_id AS sceneId, completed, quiz_score AS quizScore, reasoning, confidence, correct FROM progress WHERE lesson_id = ?"
      ).all(lessonId),
    all: () =>
      db.prepare(
        "SELECT lesson_id AS lessonId, scene_id AS sceneId, completed, quiz_score AS quizScore, reasoning, confidence, correct FROM progress"
      ).all()
  };

  const flashcards = {
    add: (cards: Record<string, unknown>[]) => {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO flashcards
         (id, lesson_id, scene_id, topic, question, answer, state, due_at, interval, ease, reps, lapses, last_grade, created_at, updated_at)
         VALUES (@id, @lessonId, @sceneId, @topic, @question, @answer, 'new', @dueAt, 0, 2.5, 0, 0, NULL, @ts, @ts)`
      );
      const alreadyHave = db.prepare("SELECT 1 FROM flashcards WHERE lesson_id = ? AND question = ? LIMIT 1");
      const now = new Date().toISOString();
      const run = db.transaction((rows: Record<string, unknown>[]) => {
        // dedupe on the CONTENT, not a positional id: ids derived from the
        // index let a re-seed after a rebuild insert the same question again
        // under a new id, and the caller used to be told every row was added.
        let added = 0;
        for (const c of rows) {
          if (alreadyHave.get(c.lessonId, c.question)) continue;
          stmt.run({ ...c, dueAt: now, ts: now });
          added++;
        }
        return added;
      });
      return run(cards) as number;
    },
    due: (limit = 20) =>
      db
        .prepare(
          `SELECT id, lesson_id AS lessonId, scene_id AS sceneId, topic, question, answer, state,
                  due_at AS dueAt, interval, ease, reps, lapses, last_grade AS lastGrade
           FROM flashcards WHERE due_at <= ? ORDER BY due_at ASC LIMIT ?`
        )
        .all(new Date().toISOString(), limit),
    list: () =>
      db
        .prepare(
          `SELECT id, lesson_id AS lessonId, scene_id AS sceneId, topic, question, answer, state,
                  due_at AS dueAt, interval, ease, reps, lapses, last_grade AS lastGrade
           FROM flashcards ORDER BY created_at DESC`
        )
        .all(),
    grade: (id: string, patch: Record<string, unknown>) =>
      db
        .prepare(
          `UPDATE flashcards SET state=@state, due_at=@dueAt, interval=@interval, ease=@ease,
            reps=@reps, lapses=@lapses, last_grade=@lastGrade, updated_at=@ts WHERE id=@id`
        )
        .run({ ...patch, ts: new Date().toISOString(), id }),
    count: () => {
      const now = new Date().toISOString();
      const total = db.prepare("SELECT COUNT(*) AS n FROM flashcards").get() as { n: number };
      const due = db.prepare("SELECT COUNT(*) AS n FROM flashcards WHERE due_at <= ?").get(now) as { n: number };
      return { total: total.n, due: due.n };
    }
  };

  return { documents, jobs, lessons, progress, flashcards, close: () => db.close() };
}