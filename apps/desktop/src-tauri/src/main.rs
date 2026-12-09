#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;

use db::Db;
use tauri::Manager;

/// Step 3: native SQLite core. On boot: create DB in app data dir, run migrations,
/// sweep orphaned jobs (F7), hand the Db to the frontend via Tauri state.
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("app_data_dir: {e}"))?;
            let db = Db::init(&dir.join("learnsmith.sqlite"))
                .map_err(|e| format!("db init: {e}"))?;
            let swept = db.sweep_jobs().map_err(|e| e.to_string())?;
            if swept > 0 {
                eprintln!("[boot] swept {swept} orphaned job(s) from a previous run");
            }
            app.manage(db);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::db_health,
            db::db_sweep_jobs,
            db::db_add_document,
            db::db_list_documents,
            db::db_add_job,
            db::db_update_job,
            db::db_get_job,
            db::db_add_lesson,
            db::db_list_lessons,
            db::db_get_lesson,
            db::db_set_progress,
            db::db_get_progress,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LearnSmith");
}