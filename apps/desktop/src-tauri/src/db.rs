//! Kitsune storage core (blueprint Step 3, decisions D2/D13).
//!
//! One SQLite file in the app data dir. Rusqlite `bundled` (no system SQLite).
//! Startup runs migrations + the restart sweep (running/queued jobs â†’ failed) so a
//! killed sidecar can never leave a job "running" forever (review finding F7).

use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::sync::Mutex;

pub struct Db {
    conn: Mutex<Connection>,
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
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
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
    fn migrate(&self) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        let current: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM migrations",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        // (version, sql) â€” append here as the app grows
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
            conn.execute_batch(sql).map_err(|e| {
                format!("migration {version} failed: {e}")
            })?;
            conn.execute(
                "INSERT INTO migrations (version, applied_at) VALUES (?1, ?2)",
                params![version, now()],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn migrations_applied(&self) -> Result<i64, String> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM migrations",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
    }

    /// F7: a job left queued/running by a dead process can never finish â€” fail it.
    pub fn sweep_jobs(&self) -> Result<usize, String> {
        let conn = self.conn.lock().unwrap();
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
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO documents
             (id, original_name, bytes, mime, status, needs_ocr, pages, images, text_chars,
              error, source_url, created_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)",
            params![
                doc["id"].as_str().unwrap_or_default(),
                doc["originalName"].as_str().unwrap_or_default(),
                doc["bytes"].as_i64().unwrap_or_default(),
                doc["mime"].as_str().unwrap_or_default(),
                doc["status"].as_str().unwrap_or("queued"),
                doc["needsOcr"].as_bool().unwrap_or(false) as i64,
                doc["pages"].as_i64(),
                doc["images"].as_i64(),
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
        let conn = self.conn.lock().unwrap();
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
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO jobs (id, type, state, progress_json, created_at, updated_at)
             VALUES (?1,?2,'queued','{}',?3,?3)",
            params![id, kind, now()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_job(&self, id: &str, state: &str, progress: &Value) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET state=?2, progress_json=?3, updated_at=?4 WHERE id=?1",
            params![id, state, progress.to_string(), now()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_job(&self, id: &str) -> Result<Value, String> {
        let conn = self.conn.lock().unwrap();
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
        let conn = self.conn.lock().unwrap();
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
        let conn = self.conn.lock().unwrap();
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
        let conn = self.conn.lock().unwrap();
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
        let conn = self.conn.lock().unwrap();
        let reasoning = evidence
            .and_then(|e| e.get("reasoning"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let confidence = evidence.and_then(|e| e.get("confidence")).and_then(|v| v.as_i64());
        let correct = evidence
            .and_then(|e| e.get("correct"))
            .and_then(|v| v.as_bool())
            .map(|b| b as i64);
        conn.execute(
            "INSERT INTO progress (lesson_id, scene_id, completed, quiz_score, updated_at, reasoning, confidence, correct)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
             ON CONFLICT (lesson_id, scene_id)
             DO UPDATE SET completed=?3, quiz_score=?4, updated_at=?5, reasoning=?6, confidence=?7, correct=?8",
            params![lesson_id, scene_id, completed as i64, score, now(), reasoning, confidence, correct],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_progress(&self, lesson_id: &str) -> Result<Value, String> {
        let conn = self.conn.lock().unwrap();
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

#[tauri::command]
pub fn db_sweep_jobs(db: tauri::State<'_, Db>) -> Result<Value, String> {
    Ok(json!({ "failed": db.sweep_jobs()? }))
}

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
    fn migration_is_idempotent() {
        let db = Db::init_memory();
        assert_eq!(db.migrations_applied().unwrap(), 3); // 001 + 002 + 003
        db.migrate().unwrap(); // second run applies nothing
        assert_eq!(db.migrations_applied().unwrap(), 3);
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