//! Kitsune storage core (blueprint Step 3, decisions D2/D13).
//!
//! One SQLite file in the app data dir. Rusqlite `bundled` (no system SQLite).
//! Startup runs migrations + the restart sweep (running/queued jobs â†’ failed) so a
//! killed sidecar can never leave a job "running" forever (review finding F7).

use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::sync::{Mutex, MutexGuard};

pub struct Db {
    conn: Mutex<Connection>,
}

/// Poison-tolerant lock: without this, one panic while holding the guard
/// permanently poisons the mutex and every later DB command panics too — the
/// database would be dead for the rest of the session with no recovery.
fn lock(m: &Mutex<Connection>) -> MutexGuard<'_, Connection> {
    match m.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    }
}

fn now() -> String {
    chrono_free_now()
}

// tiny ISO-8601 UTC without pulling chrono (keep the binary lean)
fn chrono_free_now() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // days since epoch â†’ y/m/d (civil from inverse of days_from_civil)
    let z = (secs / 86400) as i64 + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    let hms = secs % 86400;
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        y,
        m,
        d,
        hms / 3600,
        (hms % 3600) / 60,
        hms % 60
    )
}

impl Db {
    pub fn init(path: &std::path::Path) -> Result<Self, String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let conn = Connection::open(path).map_err(|e| e.to_string())?;
        // busy_timeout is mandatory here: this file is ALSO written by the Node
        // engine, and rusqlite installs no default busy handler (effective 0),
        // so any Rust write colliding with an engine write failed instantly.
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;")
            .map_err(|e| e.to_string())?;
        let db = Db {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn init_memory() -> Self {
        let conn = Connection::open_in_memory().unwrap();
        let db = Db {
            conn: Mutex::new(conn),
        };
        db.migrate().unwrap();
        db
    }

    /// Embedded SQL migrations, applied by version. Idempotent.
    ///
    /// Each migration runs inside its OWN transaction together with its version
    /// row. Two separate statements meant a crash between them left the schema
    /// migrated with no version row; the next boot re-ran the migration and died
    /// on "duplicate column name", which in a windows-subsystem release build
    /// means the app silently refuses to open forever.
    fn migrate(&self) -> Result<(), String> {
        let conn = lock(&self.conn);
        let current: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM migrations",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        // (version, sql) — append here as the app grows
        let migrations: Vec<(i64, &str)> = vec![
            (1, include_str!("../migrations/001_init.sql")),
            (2, include_str!("../migrations/002_documents_text.sql")),
            (3, include_str!("../migrations/003_answer_evidence.sql")),
            (4, include_str!("../migrations/004_flashcards.sql"))
        ];
        for (version, sql) in migrations {
            if version <= current {
                continue;
            }
            conn.execute_batch("BEGIN").map_err(|e| e.to_string())?;
            match conn.execute_batch(sql) {
                Ok(()) => {}
                // Self-healing: a DB corrupted by the OLD non-transactional path
                // (schema changed, version row missing) would otherwise brick
                // the app on every boot — "duplicate column name" forever, with
                // no console in a release build. If the statement is "already
                // applied", record the version and carry on.
                Err(e) => {
                    let msg = e.to_string().to_lowercase();
                    let already = msg.contains("duplicate column")
                        || msg.contains("already exists");
                    let _ = conn.execute_batch("ROLLBACK");
                    if already {
                        eprintln!(
                            "[db] migration {version} was already applied but its version row was missing — recording it and continuing"
                        );
                        conn.execute(
                            "INSERT OR IGNORE INTO migrations (version, applied_at) VALUES (?1, ?2)",
                            params![version, now()],
                        )
                        .map_err(|e| e.to_string())?;
                        continue;
                    }
                    return Err(format!("migration {version} failed: {e}"));
                }
            }
            if let Err(e) = conn.execute(
                "INSERT INTO migrations (version, applied_at) VALUES (?1, ?2)",
                params![version, now()],
            ) {
                let _ = conn.execute_batch("ROLLBACK");
                return Err(format!("migration {version} version row failed: {e}"));
            }
            if let Err(e) = conn.execute_batch("COMMIT") {
                let _ = conn.execute_batch("ROLLBACK");
                return Err(format!("migration {version} commit failed: {e}"));
            }
        }
        Ok(())
    }

    pub fn migrations_applied(&self) -> Result<i64, String> {
        let conn = lock(&self.conn);
        conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM migrations",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
    }

    /// Seed the bundled demo classroom on a FRESH install.
    ///
    /// A first-time user should never meet an empty Library — the demo is a
    /// real classroom, built by this app's own pipeline, that shows what a
    /// session actually feels like. It is inserted only when no classrooms
    /// exist yet, so a returning user never gets it back (and can delete it
    /// permanently once they build their own).
    pub fn seed_demo_if_empty(&self) -> Result<bool, String> {
        let conn = lock(&self.conn);
        // `_` is a LIKE wildcard, so it must be escaped — otherwise any id with
        // an underscore in that position would match
        let classrooms: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM lessons WHERE id LIKE 'les\\_%' ESCAPE '\\'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if classrooms > 0 {
            return Ok(false);
        }
        // parse on its own line so a broken fixture reports itself clearly
        let demo: Value = serde_json::from_str(include_str!("../demo/demo-lesson.json"))
            .map_err(|e| format!("bundled demo lesson is not valid JSON: {e}"))?;
        conn.execute(
            "INSERT OR REPLACE INTO lessons
             (id, outline_id, title, description, dsl_json, created_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?6)",
            params![
                demo["id"].as_str().unwrap_or_default(),
                demo["outlineId"].as_str(),
                demo["title"].as_str().unwrap_or_default(),
                demo["description"].as_str().unwrap_or_default(),
                demo["dsl"].to_string(),
                now(),
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(true)
    }

    /// F7: a job left queued/running by a dead process can never finish — fail it.
    pub fn sweep_jobs(&self) -> Result<usize, String> {
        let conn = lock(&self.conn);
        let n = conn
            .execute(
                "UPDATE jobs SET state='failed', error='server restarted', updated_at=?1
                 WHERE state IN ('queued','running')",
                params![now()],
            )
            .map_err(|e| e.to_string())?;
        Ok(n)
    }

    pub fn health(&self) -> Result<Value, String> {
        Ok(json!({ "ok": true, "migrationsApplied": self.migrations_applied()? }))
    }

    // â”€â”€ documents â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    pub fn add_document(&self, doc: &Value) -> Result<(), String> {
        let conn = lock(&self.conn);
        // NOT `INSERT OR REPLACE`: OR REPLACE deletes and re-inserts, so every
        // unlisted column resets to NULL — which silently destroyed `text` (the
        // extracted document text, migration 002) whenever a document was
        // re-added after the engine had already extracted it. Upsert instead.
        conn.execute(
            "INSERT INTO documents
             (id, original_name, bytes, mime, status, needs_ocr, pages, images, text, text_chars,
              error, source_url, created_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)
             ON CONFLICT (id) DO UPDATE SET
               original_name=excluded.original_name, bytes=excluded.bytes, mime=excluded.mime,
               status=excluded.status, needs_ocr=excluded.needs_ocr, pages=excluded.pages,
               images=excluded.images, text_chars=excluded.text_chars, error=excluded.error,
               source_url=excluded.source_url, updated_at=excluded.updated_at,
               text=COALESCE(excluded.text, documents.text)",
            params![
                doc["id"].as_str().unwrap_or_default(),
                doc["originalName"].as_str().unwrap_or_default(),
                doc["bytes"].as_i64().unwrap_or_default(),
                doc["mime"].as_str().unwrap_or_default(),
                doc["status"].as_str().unwrap_or("queued"),
                doc["needsOcr"].as_bool().unwrap_or(false) as i64,
                doc["pages"].as_i64(),
                doc["images"].as_i64(),
                doc["text"].as_str(),
                doc["textChars"].as_i64(),
                doc["error"].as_str(),
                doc["sourceUrl"].as_str(),
                now(),
                now(),
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_documents(&self) -> Result<Value, String> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare(
                "SELECT id, original_name, bytes, mime, status, needs_ocr, pages, images,
                        text_chars, error, source_url, created_at, updated_at
                 FROM documents ORDER BY created_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(json!({
                    "id": r.get::<_, String>(0)?,
                    "originalName": r.get::<_, String>(1)?,
                    "bytes": r.get::<_, i64>(2)?,
                    "mime": r.get::<_, String>(3)?,
                    "status": r.get::<_, String>(4)?,
                    "needsOcr": r.get::<_, i64>(5)? != 0,
                    "pages": r.get::<_, Option<i64>>(6)?,
                    "images": r.get::<_, Option<i64>>(7)?,
                    "textChars": r.get::<_, Option<i64>>(8)?,
                    "error": r.get::<_, Option<String>>(9)?,
                    "sourceUrl": r.get::<_, Option<String>>(10)?,
                    "createdAt": r.get::<_, String>(11)?,
                }))
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| e.to_string())?);
        }
        Ok(json!(out))
    }

    // â”€â”€ jobs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    pub fn add_job(&self, id: &str, kind: &str) -> Result<(), String> {
        let conn = lock(&self.conn);
        conn.execute(
            "INSERT INTO jobs (id, type, state, progress_json, created_at, updated_at)
             VALUES (?1,?2,'queued','{}',?3,?3)",
            params![id, kind, now()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_job(&self, id: &str, state: &str, progress: &Value) -> Result<(), String> {
        let conn = lock(&self.conn);
        conn.execute(
            "UPDATE jobs SET state=?2, progress_json=?3, updated_at=?4 WHERE id=?1",
            params![id, state, progress.to_string(), now()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_job(&self, id: &str) -> Result<Value, String> {
        let conn = lock(&self.conn);
        conn.query_row(
            "SELECT id, type, state, progress_json, result_json, error, created_at, updated_at
             FROM jobs WHERE id=?1",
            params![id],
            |r| {
                Ok(json!({
                    "id": r.get::<_, String>(0)?,
                    "type": r.get::<_, String>(1)?,
                    "state": r.get::<_, String>(2)?,
                    "progress": serde_json::from_str::<Value>(&r.get::<_, String>(3)?).unwrap_or(json!({})),
                    "result": r.get::<_, Option<String>>(4)?.and_then(|s| serde_json::from_str::<Value>(&s).ok()),
                    "error": r.get::<_, Option<String>>(5)?,
                    "createdAt": r.get::<_, String>(6)?,
                    "updatedAt": r.get::<_, String>(7)?,
                }))
            },
        )
        .map_err(|e| e.to_string())
    }

    // â”€â”€ lessons â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    pub fn add_lesson(&self, lesson: &Value) -> Result<(), String> {
        let conn = lock(&self.conn);
        conn.execute(
            "INSERT OR REPLACE INTO lessons
             (id, outline_id, title, description, dsl_json, created_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?6)",
            params![
                lesson["id"].as_str().unwrap_or_default(),
                lesson["outlineId"].as_str(),
                lesson["title"].as_str().unwrap_or_default(),
                lesson["description"].as_str().unwrap_or_default(),
                lesson["dsl"].to_string(),
                now(),
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_lessons(&self) -> Result<Value, String> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare(
                "SELECT id, title, description, created_at FROM lessons ORDER BY created_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(json!({
                    "id": r.get::<_, String>(0)?,
                    "title": r.get::<_, String>(1)?,
                    "description": r.get::<_, String>(2)?,
                    "createdAt": r.get::<_, String>(3)?,
                }))
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| e.to_string())?);
        }
        Ok(json!(out))
    }

    pub fn get_lesson(&self, id: &str) -> Result<Value, String> {
        let conn = lock(&self.conn);
        conn.query_row(
            "SELECT id, outline_id, title, description, dsl_json, created_at FROM lessons WHERE id=?1",
            params![id],
            |r| {
                let dsl = r.get::<_, String>(4)?;
                Ok(json!({
                    "id": r.get::<_, String>(0)?,
                    "outlineId": r.get::<_, Option<String>>(1)?,
                    "title": r.get::<_, String>(2)?,
                    "description": r.get::<_, String>(3)?,
                    "dsl": serde_json::from_str::<Value>(&dsl).unwrap_or(json!({})),
                    "createdAt": r.get::<_, String>(5)?,
                }))
            },
        )
        .map_err(|e| e.to_string())
    }

    // â”€â”€ progress â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    /// Record an answer's evidence: the learner's own words, how sure they were,
    /// and whether they were right. `evidence` carries them (None on slide scenes).
    pub fn set_progress(
        &self,
        lesson_id: &str,
        scene_id: &str,
        completed: bool,
        score: Option<f64>,
        evidence: Option<&Value>,
    ) -> Result<(), String> {
        let conn = lock(&self.conn);
        let reasoning = evidence
            .and_then(|e| e.get("reasoning"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let confidence = evidence.and_then(|e| e.get("confidence")).and_then(|v| v.as_i64());
        let correct = evidence
            .and_then(|e| e.get("correct"))
            .and_then(|v| v.as_bool())
            .map(|b| b as i64);
        // COALESCE on the evidence columns: the frontend also sends completion for
        // plain slide scenes with no evidence, and this path is the fallback used
        // exactly when the engine is down. Overwriting unconditionally destroyed
        // the reasoning/confidence/correct the review screen and knowledge map
        // depend on — one slide click could erase a quiz answer's evidence.
        conn.execute(
            "INSERT INTO progress (lesson_id, scene_id, completed, quiz_score, updated_at, reasoning, confidence, correct)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
             ON CONFLICT (lesson_id, scene_id)
             DO UPDATE SET completed=?3, quiz_score=COALESCE(?4, progress.quiz_score), updated_at=?5,
                           reasoning=COALESCE(?6, progress.reasoning),
                           confidence=COALESCE(?7, progress.confidence),
                           correct=COALESCE(?8, progress.correct)",
            params![lesson_id, scene_id, completed as i64, score, now(), reasoning, confidence, correct],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_progress(&self, lesson_id: &str) -> Result<Value, String> {
        let conn = lock(&self.conn);
        let mut stmt = conn
            .prepare(
                "SELECT scene_id, completed, quiz_score, updated_at, reasoning, confidence, correct
                 FROM progress WHERE lesson_id=?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![lesson_id], |r| {
                Ok(json!({
                    "sceneId": r.get::<_, String>(0)?,
                    "completed": r.get::<_, i64>(1)? != 0,
                    "quizScore": r.get::<_, Option<f64>>(2)?,
                    "updatedAt": r.get::<_, String>(3)?,
                    "reasoning": r.get::<_, Option<String>>(4)?,
                    "confidence": r.get::<_, Option<i64>>(5)?,
                    "correct": r.get::<_, Option<i64>>(6)?.map(|c| c != 0),
                }))
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| e.to_string())?);
        }
        Ok(json!(out))
    }
}

// â”€â”€ Tauri commands (thin, typed wrappers) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
#[tauri::command]
pub fn db_health(db: tauri::State<'_, Db>) -> Result<Value, String> {
    db.health()
}

// db_sweep_jobs is deliberately NOT a command: exposed, any JS in the webview
// could mark a genuinely running generation as "server restarted" and erase its
// error text. It runs only from boot (main.rs setup) and the sidecar supervisor.

#[tauri::command]
pub fn db_add_document(db: tauri::State<'_, Db>, doc: Value) -> Result<(), String> {
    db.add_document(&doc)
}

#[tauri::command]
pub fn db_list_documents(db: tauri::State<'_, Db>) -> Result<Value, String> {
    db.list_documents()
}

#[tauri::command]
pub fn db_add_job(db: tauri::State<'_, Db>, id: String, kind: String) -> Result<(), String> {
    db.add_job(&id, &kind)
}

#[tauri::command]
pub fn db_update_job(db: tauri::State<'_, Db>, id: String, state: String, progress: Value) -> Result<(), String> {
    db.update_job(&id, &state, &progress)
}

#[tauri::command]
pub fn db_get_job(db: tauri::State<'_, Db>, id: String) -> Result<Value, String> {
    db.get_job(&id)
}

#[tauri::command]
pub fn db_add_lesson(db: tauri::State<'_, Db>, lesson: Value) -> Result<(), String> {
    db.add_lesson(&lesson)
}

#[tauri::command]
pub fn db_list_lessons(db: tauri::State<'_, Db>) -> Result<Value, String> {
    db.list_lessons()
}

#[tauri::command]
pub fn db_get_lesson(db: tauri::State<'_, Db>, id: String) -> Result<Value, String> {
    db.get_lesson(&id)
}

#[tauri::command]
pub fn db_set_progress(
    db: tauri::State<'_, Db>,
    lesson_id: String,
    scene_id: String,
    completed: bool,
    score: Option<f64>,
    evidence: Option<Value>,
) -> Result<(), String> {
    db.set_progress(&lesson_id, &scene_id, completed, score, evidence.as_ref())
}

#[tauri::command]
pub fn db_get_progress(db: tauri::State<'_, Db>, lesson_id: String) -> Result<Value, String> {
    db.get_progress(&lesson_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn demo_seeds_only_on_a_fresh_install() {
        let db = Db::init_memory();
        // fresh DB: the demo is inserted
        assert!(db.seed_demo_if_empty().unwrap());
        let lessons = db.list_lessons().unwrap();
        assert_eq!(lessons.as_array().unwrap().len(), 1);
        assert_eq!(lessons[0]["id"], "les_demo_vibecode");

        // a second call is a no-op — never duplicate it
        assert!(!db.seed_demo_if_empty().unwrap());
        assert_eq!(db.list_lessons().unwrap().as_array().unwrap().len(), 1);

        // once the learner has their OWN classroom, it never comes back
        db.add_lesson(&json!({ "id": "les_mine", "title": "My own", "description": "", "dsl": { "modules": [] } }))
            .unwrap();
        db.add_lesson(&json!({ "id": "les_demo_vibecode", "title": "x", "description": "", "dsl": { "modules": [] } }))
            .unwrap(); // simulate deleting the demo (REPLACE)
        let conn = lock(&db.conn);
        conn.execute("DELETE FROM lessons WHERE id = 'les_demo_vibecode'", []).unwrap();
        drop(conn);
        assert!(!db.seed_demo_if_empty().unwrap(), "must not re-seed when a real classroom exists");
        assert_eq!(db.list_lessons().unwrap().as_array().unwrap().len(), 1);
        assert_eq!(db.list_lessons().unwrap()[0]["id"], "les_mine");
    }

    #[test]
    fn demo_seeds_even_when_only_outline_records_exist() {
        // an outline the learner planned but never built is NOT a classroom: a
        // fresh install with only outlines must still get the demo
        let db = Db::init_memory();
        db.add_lesson(&json!({ "id": "out_abc", "title": "just a plan", "description": "", "dsl": { "outline": { "title": "x" } } }))
            .unwrap();
        assert!(db.seed_demo_if_empty().unwrap());
    }

    #[test]
    fn migration_is_idempotent() {
        let db = Db::init_memory();
        assert_eq!(db.migrations_applied().unwrap(), 4); // 001..004
        db.migrate().unwrap(); // second run applies nothing
        assert_eq!(db.migrations_applied().unwrap(), 4);
    }

    /// A DB corrupted by the old non-transactional migrations (schema changed,
    /// version row missing) must open, not brick. Simulate exactly that: drop
    /// v2's version row while keeping its `text` column, then re-migrate.
    #[test]
    fn migration_heals_a_db_whose_version_row_was_lost() {
        let db = Db::init_memory();
        {
            // NOTE: the guard must be dropped before any other method is called —
            // the mutex is not reentrant, so holding it here self-deadlocks.
            //
            // Drop the LAST version row so `current` actually rewinds: MAX(version)
            // is what gates the loop, and leaving 003 behind would make the DB
            // look fully migrated.
            let conn = lock(&db.conn);
            for v in [3, 4] {
                conn.execute("DELETE FROM migrations WHERE version = ?1", params![v]).unwrap();
            }
        }
        assert_eq!(db.migrations_applied().unwrap(), 2); // 003/004 "unapplied"
        db.migrate().unwrap(); // 003 re-runs: "duplicate column name: reasoning"
        assert_eq!(db.migrations_applied().unwrap(), 4); // healed, self-recorded
        // and the app still works
        db.add_document(&json!({ "id": "doc-1", "originalName": "a.pdf", "bytes": 1, "mime": "application/pdf" }))
            .unwrap();
        assert_eq!(db.list_documents().unwrap().as_array().unwrap().len(), 1);
    }

    /// A no-evidence completion must not erase evidence already stored.
    #[test]
    fn progress_without_evidence_preserves_stored_evidence() {
        let db = Db::init_memory();
        db.add_lesson(&json!({ "id": "L1", "title": "t", "description": "d", "dsl": {} })).unwrap();
        db.set_progress(
            "L1",
            "s1",
            true,
            Some(0.0),
            Some(&json!({ "reasoning": "wrong model", "confidence": 2, "correct": false })),
        )
        .unwrap();
        // a plain slide completion (no evidence) arrives afterwards
        db.set_progress("L1", "s1", true, None, None).unwrap();
        let p = db.get_progress("L1").unwrap();
        assert_eq!(p[0]["reasoning"], "wrong model");
        assert_eq!(p[0]["confidence"], 2);
        assert_eq!(p[0]["correct"], false);
        assert_eq!(p[0]["quizScore"], 0.0); // score also preserved, not nulled
    }

    #[test]
    fn sweep_fails_orphaned_jobs() {
        let db = Db::init_memory();
        db.add_job("job-1", "classroom").unwrap();
        db.update_job("job-1", "running", &json!({ "step": "generating_scenes" })).unwrap();
        assert_eq!(db.sweep_jobs().unwrap(), 1);
        let job = db.get_job("job-1").unwrap();
        assert_eq!(job["state"], "failed");
        assert_eq!(job["error"], "server restarted");
        db.sweep_jobs().unwrap(); // no-op on second call
    }

    #[test]
    fn document_roundtrip() {
        let db = Db::init_memory();
        db.add_document(&json!({
            "id": "doc-1", "originalName": "feedback-in-amplifiers.pdf", "bytes": 299248,
            "mime": "application/pdf", "status": "ready", "needsOcr": true,
            "pages": 14, "images": 0, "textChars": 20281
        })).unwrap();
        let list = db.list_documents().unwrap();
        assert_eq!(list.as_array().unwrap().len(), 1);
        assert_eq!(list[0]["originalName"], "feedback-in-amplifiers.pdf");
        assert_eq!(list[0]["needsOcr"], true);
        assert_eq!(list[0]["textChars"], 20281);
    }

    #[test]
    fn lesson_and_progress_roundtrip() {
        let db = Db::init_memory();
        db.add_lesson(&json!({
            "id": "L1", "title": "ECT281", "description": "exam prep",
            "dsl": { "scenes": [ { "id": "s1", "type": "slide" } ] }
        })).unwrap();
        let lesson = db.get_lesson("L1").unwrap();
        assert_eq!(lesson["dsl"]["scenes"][0]["id"], "s1");
        db.set_progress("L1", "s1", true, Some(1.0), None).unwrap();
        let p = db.get_progress("L1").unwrap();
        assert_eq!(p[0]["completed"], true);
        assert_eq!(p[0]["quizScore"], 1.0);
    }

    #[test]
    fn answer_evidence_roundtrip() {
        let db = Db::init_memory();
        db.add_lesson(&json!({ "id": "L1", "title": "ECT281", "description": "exam prep", "dsl": {} })).unwrap();
        db.set_progress(
            "L1",
            "s1",
            true,
            Some(0.0),
            Some(&json!({ "reasoning": "I thought feedback lowers gain", "confidence": 1, "correct": false })),
        )
        .unwrap();
        let p = db.get_progress("L1").unwrap();
        assert_eq!(p[0]["reasoning"], "I thought feedback lowers gain");
        assert_eq!(p[0]["confidence"], 1);
        assert_eq!(p[0]["correct"], false);
    }
}