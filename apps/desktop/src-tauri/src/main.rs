#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Step 0 shell: native window with no decorations (ui-spec §2 TitleBar draws its own).
// Rust core gains SQLite + sidecar spawning in Steps 1–3.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running LearnSmith");
}