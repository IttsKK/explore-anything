//! Persistence under ~/.explore-anything: saved workspaces and runtime info.

use serde_json::{json, Value};
use std::fs;
use std::io;
use std::path::PathBuf;

/// ~/.explore-anything, or EXPLORE_HOME (as the MCP server reads it), so tests and dev runs never touch a real install.
pub fn home_dir() -> PathBuf {
    if let Some(home) = std::env::var_os("EXPLORE_HOME").filter(|h| !h.is_empty()) {
        return PathBuf::from(home);
    }
    dirs::home_dir().unwrap_or_else(|| PathBuf::from(".")).join(".explore-anything")
}

pub fn workspaces_dir() -> PathBuf {
    home_dir().join("workspaces")
}

/// Ids come from the webview; only allow plain names so paths can't escape.
pub fn safe_id(id: &str) -> Result<&str, String> {
    let ok = !id.is_empty() && id.len() <= 80 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if ok { Ok(id) } else { Err(format!("invalid workspace id {id:?}")) }
}

/// Tens of seconds of small pictures; anything past this is a mistake.
const MAX_RECORDING: u64 = 120_000_000;

/// Something the learner chose to keep, in ~/.explore-anything/recordings: written in pieces, readable only by them.
pub fn keep_recording(name: &str, piece: &[u8], first: bool) -> Result<String, String> {
    use std::io::Write;
    let path = home_dir().join("recordings").join(format!("{}.rec", safe_id(name)?));
    fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
    let mut options = fs::OpenOptions::new();
    options.write(true).create(first).append(!first);
    if first {
        options.truncate(true);
    }
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&path).map_err(|e| e.to_string())?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    if size + piece.len() as u64 > MAX_RECORDING {
        return Err("recording too large".into());
    }
    file.write_all(piece).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// Write via a temp file and rename, so a crash never leaves half a file.
fn write_atomic(path: &PathBuf, contents: &str) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, contents)?;
    fs::rename(tmp, path)
}

fn read_json(path: &PathBuf) -> Option<Value> {
    fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok())
}

pub fn workspace_exists(id: &str) -> bool {
    safe_id(id).map(|id| workspaces_dir().join(format!("{id}.json")).exists()).unwrap_or(false)
}

/// The workspace inside a saved document (`{format, version, kits, workspace}`).
fn inner(document: &Value) -> &Value {
    document.get("workspace").unwrap_or(document)
}

/// Saves a workspace document as-is; only its id is read, to name the file.
pub fn save_workspace(document: &Value) -> Result<(), String> {
    let id = inner(document).get("id").and_then(Value::as_str).ok_or("document has no workspace id")?;
    let path = workspaces_dir().join(format!("{}.json", safe_id(id)?));
    let text = serde_json::to_string(document).map_err(|e| e.to_string())?;
    write_atomic(&path, &text).map_err(|e| e.to_string())
}

pub fn load_workspace(id: &str) -> Result<Value, String> {
    let path = workspaces_dir().join(format!("{}.json", safe_id(id)?));
    read_json(&path).ok_or_else(|| format!("no saved workspace {id:?}"))
}

/// Every saved document, as saved. Home and find_lessons read them (in TypeScript), skipping
/// any they can't (older formats); a file that isn't JSON is left out here.
pub fn list_workspaces() -> Vec<Value> {
    let Ok(entries) = fs::read_dir(workspaces_dir()) else { return Vec::new() };
    entries
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| read_json(&e.path()))
        .collect()
}

/// Only when the learner deletes a lesson themselves (home asks first). Its thumbnail goes with it.
pub fn delete_workspace(id: &str) -> Result<(), String> {
    let path = workspaces_dir().join(format!("{}.json", safe_id(id)?));
    fs::remove_file(path).map_err(|e| e.to_string())?;
    crate::thumbs::remove(id);
    Ok(())
}

fn settings_path() -> PathBuf {
    home_dir().join("settings.json")
}

/// The learner's settings as saved (the webview fills in defaults), or an empty object.
pub fn load_settings() -> Value {
    read_json(&settings_path()).filter(Value::is_object).unwrap_or_else(|| json!({}))
}

pub fn save_settings(settings: &Value) -> Result<(), String> {
    if !settings.is_object() {
        return Err("settings must be an object".into());
    }
    write_atomic(&settings_path(), &settings.to_string()).map_err(|e| e.to_string())
}

pub fn write_runtime(port: u16, token: &str) -> io::Result<()> {
    let info = json!({ "port": port, "token": token, "pid": std::process::id(), "version": env!("CARGO_PKG_VERSION") });
    write_atomic(&home_dir().join("runtime.json"), &info.to_string())
}

pub fn remove_runtime() {
    let _ = fs::remove_file(home_dir().join("runtime.json"));
}
