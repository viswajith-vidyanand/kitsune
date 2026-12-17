/**
 * Sidecar supervisor — the installed app is self-sufficient: on boot it starts
 * llama-server (the local model) and the Node engine, and kills both on exit.
 *
 * Resolution order for the model: KITSUNE_MODEL env → the staged app-data dir
 * (%LOCALAPPDATA%/dev.kitsune.app/models) → the repo's binaries/ dir in dev.
 * Nothing here is fatal: if a tool can't start, the app still opens and the
 * UI shows the honest "engine offline / model missing" state.
 */
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use tauri::{AppHandle, Emitter, Manager};
use tauri::path::BaseDirectory;

use crate::db::Db;

const LLAMA_PORT: u16 = 8080;
const ENGINE_PORT: u16 = 8781;
const MODEL_FILE: &str = "qwen3-8b-q4_k_m.gguf";
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Poison-tolerant lock: a panic while holding the guard would otherwise
/// cascade into every later DB/sidecar command, permanently.
fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    match m.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    }
}

pub struct Sidecars {
    children: Mutex<Vec<(String, Child)>>,
    log_dir: PathBuf,
}

impl Sidecars {
    pub fn new(log_dir: PathBuf) -> Self {
        Self { children: Mutex::new(Vec::new()), log_dir }
    }

    fn spawn(&self, name: &str, mut cmd: Command) {
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        match cmd.spawn() {
            Ok(child) => {
                diag(&self.log_dir, &format!("spawn: {name} started (pid {})", child.id()));
                log::info!("sidecar {name} started (pid {})", child.id());
                lock(&self.children).push((name.to_string(), child));
            }
            Err(e) => {
                diag(&self.log_dir, &format!("spawn: {name} FAILED — {e}"));
                log::error!("sidecar {name} failed to start: {e}");
            }
        }
    }

    pub fn kill_all(&self) {
        let mut guard = lock(&self.children);
        for (name, child) in guard.iter_mut() {
            let _ = child.kill();
            diag(&self.log_dir, &format!("stop: {name} killed"));
            log::info!("sidecar {name} stopped");
        }
        guard.clear();
    }

    /// Where the sidecar logs live (the supervisor needs it for file diagnostics).
    pub fn log_dir(&self) -> &Path {
        &self.log_dir
    }

    /// Reap children that died on their own (crash, OOM, port taken). Returns
    /// the names that exited, so the supervisor can log/emit/sweep. A child we
    /// cannot inspect (I/O error) is kept.
    pub fn reap_dead(&self) -> Vec<String> {
        let mut guard = lock(&self.children);
        let mut dead = Vec::new();
        let mut keep = Vec::with_capacity(guard.len());
        // owned iteration so try_wait (which needs &mut Child) can be called
        for (name, mut child) in std::mem::take(&mut *guard) {
            match child.try_wait() {
                Ok(Some(status)) => {
                    diag(&self.log_dir, &format!("exit: {name} died on its own ({status})"));
                    log::warn!("sidecar {name} exited on its own ({status})");
                    dead.push(name);
                }
                Ok(None) => keep.push((name, child)),
                Err(e) => {
                    diag(&self.log_dir, &format!("exit: could not check {name} — {e}"));
                    keep.push((name, child));
                }
            }
        }
        *guard = keep;
        dead
    }
}

impl Drop for Sidecars {
    fn drop(&mut self) {
        self.kill_all();
    }
}

/** Locate the chat model: env override → staged app-data dir → dev binaries.
    The staged path is built from %LOCALAPPDATA% directly — Tauri's LocalData
    base is not guaranteed to be the identifier dir, and a miss here means the
    teacher has no brain (measured on the real install). */
pub fn find_model(app: &AppHandle) -> Option<PathBuf> {
    let saved_model = app
        .path()
        .app_data_dir()
        .ok()
        .and_then(|d| std::fs::read_to_string(d.join("engine").join("active-model.txt")).ok())
        .map(|s| PathBuf::from(s.trim()))
        .filter(|p| !p.as_os_str().is_empty() && p.exists());

    let candidates: Vec<PathBuf> = vec![
        // 1. explicit override
        std::env::var_os("KITSUNE_MODEL").map(PathBuf::from),
        // 2. user-selected or downloaded model from Setup / Settings
        saved_model,
        // 3. staged in the user's local app data (install-time / fetch-sidecars)
        std::env::var_os("LOCALAPPDATA")
            .map(|d| PathBuf::from(d).join("dev.kitsune.app").join("models").join(MODEL_FILE)),
        // 4. Tauri's own LocalData resolution, as a fallback
        app.path()
            .resolve(format!("models/{MODEL_FILE}"), BaseDirectory::LocalData)
            .ok()
            .as_deref()
            .map(plain_path),
        // 5. dev: the repo's binaries
        app.path()
            .resolve(
                format!("../../apps/desktop/binaries/tools/models/{MODEL_FILE}"),
                BaseDirectory::Resource,
            )
            .ok()
            .as_deref()
            .map(plain_path)
    ]
    .into_iter()
    .flatten()
    .filter(|p| p.exists())
    .collect();
    candidates.into_iter().next()
}

/// Tauri's path resolution returns Windows verbatim paths (`\\?\C:\…`), which
/// Node mis-resolves as the main entry (it ends up lstat'ing `C:` and dies with
/// EISDIR). Strip the prefix for anything we hand to a child process.
fn plain_path(p: &Path) -> PathBuf {
    let s = p.as_os_str().to_string_lossy();
    match s.strip_prefix(r"\\?\") {
        Some(rest) => PathBuf::from(rest),
        None => p.to_path_buf(),
    }
}

fn log_dir_for(app: &AppHandle) -> PathBuf {
    app.path()
        .resolve("", BaseDirectory::AppLocalData)
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("logs")
}

/// File-based diagnostics: log::error! is invisible without a logger, and a
/// packaged windows-subsystem app has no console. Every boot decision lands in
/// <log_dir>/sidecar.log so "why didn't the engine start?" is always answerable.
fn diag(dir: &Path, msg: &str) {
    use std::io::Write as _;
    std::fs::create_dir_all(dir).ok();
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(dir.join("sidecar.log")) {
        let _ = writeln!(f, "{msg}");
    }
}

fn open_log(dir: &Path, name: &str) -> Stdio {
    std::fs::create_dir_all(dir).ok();
    match std::fs::File::create(dir.join(format!("{name}.log"))) {
        Ok(f) => Stdio::from(f),
        Err(_) => Stdio::null(),
    }
}

pub fn spawn_all(app: &AppHandle) {
    let logs = log_dir_for(app);
    app.manage(Sidecars::new(logs.clone()));

    let resource = plain_path(&app.path().resolve("", BaseDirectory::Resource).unwrap_or_default());
    let tools = resource.join("tools");
    let llama = tools.join("llama-server.exe");
    diag(&logs, &format!("boot: resource dir = {}", resource.display()));
    diag(&logs, &format!("boot: llama-server at {} (exists: {})", llama.display(), llama.exists()));

    // ── llama-server: the local model, pinned flags (decisions.md §3') ────────
    let model = find_model(app);
    diag(
        &logs,
        &format!(
            "boot: model = {}",
            model.as_ref().map(|m| m.display().to_string()).unwrap_or_else(|| "NOT FOUND".into())
        )
    );
    // If a healthy llama-server is already answering (the engine restarts one
    // itself after a model change, detached), ADOPT it. Spawning a second copy
    // would fail to bind 8080 and die silently, and then the readiness probe
    // would answer from the orphan — an invisible "ready" that holds GBs of VRAM.
    if port_answers(LLAMA_PORT, "/health") {
        diag(
            &logs,
            "boot: llama-server already answering on 8080 — adopting it, not spawning a second copy",
        );
        log::info!("adopting existing llama-server on {LLAMA_PORT}");
    } else {
    match model {
        Some(model) if llama.exists() => {
            let mut cmd = Command::new(&llama);
            cmd.args([
                "-m",
                model.to_str().unwrap_or_default(),
                "-c",
                "16384",
                "--fit",
                "off",
                "-ngl",
                "auto",
                "-ctk",
                "q8_0",
                "-ctv",
                "q8_0",
                "--host",
                "127.0.0.1",
                "--port",
                &LLAMA_PORT.to_string(),
            ])
            .current_dir(&tools) // the CUDA/ggml DLLs live next to the exe
            .stdout(open_log(&logs, "llama-server"))
            .stderr(open_log(&logs, "llama-server"));
            app.state::<Sidecars>().spawn("llama-server", cmd);
        }
        Some(_) => {
            diag(&logs, "boot: llama-server.exe NOT in tools/ — model server cannot start");
            log::error!("llama-server.exe not found in tools/ — the model server can't start");
        }
        None => {
            diag(&logs, "boot: model NOT FOUND — looked for KITSUNE_MODEL, LocalData/models/, dev binaries");
            log::error!("model not found — stage it in %LOCALAPPDATA%/dev.kitsune.app/models/");
        }
    }
    }

    // ── engine: the bundled Node sidecar ─────────────────────────────────────
    let engine = resource.join("engine").join("engine.cjs");
    let node = resource.join("node").join("node.exe");
    if engine.exists() && node.exists() {
        // ONE SQLite file shared with the Rust core (app_data_dir, roaming) —
        // never AppLocalData, or the two halves would see different lessons.
        let app_data = plain_path(&app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| std::env::temp_dir()));
        diag(&logs, &format!("boot: app_data = {}", app_data.display()));
        let models_dir = std::env::var_os("LOCALAPPDATA")
            .map(|d| PathBuf::from(d).join("dev.kitsune.app").join("models"))
            .unwrap_or_else(|| app_data.join("models"));
        let mut cmd = Command::new(&node);
        cmd.arg(&engine)
            .env("KITSUNE_ENGINE_HOME", app_data.join("engine"))
            .env("KITSUNE_MODELS_DIR", models_dir)
            .env("KITSUNE_LLAMA_BIN", &llama)
            .env("KITSUNE_SKILLS_DIR", resource.join("skills"))
            .env("KITSUNE_MIGRATIONS_DIR", resource.join("migrations"))
            .env(
                "KITSUNE_OPENMAIC_PROMPTS_DIR",
                resource.join("openmaic-prompts").join("prompts"),
            )
            .env("LEARNSMITH_DB", app_data.join("kitsune.sqlite"))
            .env("LEARNSMITH_ENGINE_PORT", ENGINE_PORT.to_string())
            .env("LEARNSMITH_MODEL_BASE_URL", format!("http://127.0.0.1:{LLAMA_PORT}/v1"))
            .stdout(open_log(&logs, "engine"))
            .stderr(open_log(&logs, "engine"));
        app.state::<Sidecars>().spawn("engine", cmd);
    } else {
        diag(&logs, "boot: engine bundle missing from resources — run scripts/bundle-engine.mjs");
        log::error!("engine bundle missing from resources — run scripts/bundle-engine.mjs");
    }
}

/// Wait for both ports to answer, in the background, logging honest readiness.
/// One-shot by design: it answers "did it come up at boot", nothing more.
pub fn watch_readiness() {
    std::thread::spawn(|| {
        let deadline = Instant::now() + Duration::from_secs(240);
        let mut llama_ok = false;
        let mut engine_ok = false;
        while Instant::now() < deadline {
            if !llama_ok && port_answers(LLAMA_PORT, "/health") {
                log::info!("llama-server ready on {LLAMA_PORT}");
                llama_ok = true;
            }
            if !engine_ok && port_answers(ENGINE_PORT, "/health") {
                log::info!("engine ready on {ENGINE_PORT}");
                engine_ok = true;
            }
            if llama_ok && engine_ok {
                return;
            }
            std::thread::sleep(Duration::from_secs(3));
        }
        if !llama_ok {
            log::warn!("llama-server did not answer on {LLAMA_PORT} within 240s — check the model file and the log");
        }
        if !engine_ok {
            log::warn!("engine did not answer on {ENGINE_PORT} — check the log");
        }
    });
}

/// Liveness supervision — the missing half of watch_readiness. A sidecar that
/// dies AFTER boot (unhandled rejection in the engine, OOM, port taken) used to
/// go unnoticed forever: the app kept reporting "engine online", any generation
/// job stayed `running`, and sidecar.log showed nothing. Poll for exits; on
/// death, log it, tell the UI (so the status dot can go honest), and sweep jobs
/// that can now never finish.
pub fn supervise(app: &AppHandle) {
    let handle = app.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(2));
            let died = handle.state::<Sidecars>().reap_dead();
            for name in died {
                let _ = handle.emit("sidecar-died", &name);
                // jobs this sidecar was working on can never complete now
                match handle.state::<Db>().sweep_jobs() {
                    Ok(n) if n > 0 => {
                        diag_handle(&handle, &format!("supervise: {name} died; swept {n} stuck job(s)"));
                    }
                    _ => diag_handle(&handle, &format!("supervise: {name} died")),
                }
            }
        }
    });
}

fn diag_handle(app: &AppHandle, msg: &str) {
    let logs = app.state::<Sidecars>().log_dir().to_path_buf();
    diag(&logs, msg);
}

fn port_answers(port: u16, path: &str) -> bool {
    use std::io::{Read, Write};
    let Ok(mut stream) = std::net::TcpStream::connect_timeout(
        &format!("127.0.0.1:{port}").parse().unwrap(),
        Duration::from_secs(2),
    ) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let req = format!("GET {path} HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n");
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = [0u8; 256];
    matches!(stream.read(&mut buf), Ok(n) if String::from_utf8_lossy(&buf[..n]).contains("200"))
}