//! Clips the learner records of a lesson: pictures of the window that asks, one at a time, and
//! the finished file into Downloads. Only a window's own page is ever photographed, so this
//! needs no screen recording permission.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{Manager, WebviewWindow};

#[cfg(target_os = "macos")]
mod photo;

/// A finished clip is a few megabytes; anything past this is a mistake.
const MAX_CLIP: u64 = 200_000_000;

/// This window's page as a JPEG about `width` pixels wide.
#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn snap(window: WebviewWindow, width: f64) -> Result<tauri::ipc::Response, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    window
        .with_webview(move |webview| {
            // SAFETY: Tauri hands out this window's live WKWebView.
            let view = unsafe { &*(webview.inner() as *const objc2_web_kit::WKWebView) };
            photo::take(view, width, move |bytes| {
                let _ = tx.send(bytes);
            });
        })
        .map_err(|e| e.to_string())?;
    let bytes = rx.await.map_err(|_| "the window went away".to_string())?;
    bytes.map(tauri::ipc::Response::new).ok_or_else(|| "couldn't see the window".into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn snap(_window: WebviewWindow, _width: f64) -> Result<tauri::ipc::Response, String> {
    Err("Recording a clip isn't available here yet.".into())
}

/// A plain file name for a clip, from what the page asked for.
fn clip_name(name: &str) -> Result<(&str, &str), String> {
    let (stem, kind) = name.rsplit_once('.').ok_or("not a clip")?;
    let plain = !stem.is_empty() && stem.len() <= 80 && stem.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if plain && matches!(kind, "mp4" | "webm" | "gif") { Ok((stem, kind)) } else { Err("not a clip".into()) }
}

/// The first name that's free: a clip never replaces a file.
fn free(dir: &Path, stem: &str, kind: &str) -> PathBuf {
    (1..)
        .map(|n| dir.join(if n == 1 { format!("{stem}.{kind}") } else { format!("{stem}-{n}.{kind}") }))
        .find(|p| !p.exists())
        .unwrap()
}

fn write_piece(dir: &Path, name: &str, piece: &[u8], first: bool, last: &mut Option<PathBuf>) -> Result<PathBuf, String> {
    let (stem, kind) = clip_name(name)?;
    let said = |e: std::io::Error| e.to_string();
    let mut file = if first {
        fs::create_dir_all(dir).map_err(said)?;
        let path = free(dir, stem, kind);
        let file = fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(said)?;
        *last = Some(path);
        file
    } else {
        fs::OpenOptions::new().append(true).open(last.as_ref().ok_or("no clip started")?).map_err(said)?
    };
    if file.metadata().map_err(said)?.len() + piece.len() as u64 > MAX_CLIP {
        return Err("clip too large".into());
    }
    file.write_all(piece).map_err(said)?;
    last.clone().ok_or_else(|| "no clip started".into())
}

/// The clip being written, so later pieces go to the same file and only that file can be shown.
static LAST: std::sync::Mutex<Option<PathBuf>> = std::sync::Mutex::new(None);

/// Adds a piece of a finished clip to a new file in Downloads. Its name and whether it starts the file are headers.
#[tauri::command]
pub fn save_clip(app: tauri::AppHandle, request: tauri::ipc::Request) -> Result<String, String> {
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).unwrap_or_default();
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("not a clip".into()) };
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let mut last = LAST.lock().map_err(|e| e.to_string())?;
    write_piece(&dir, header("name"), bytes, header("first") == "1", &mut last).map(|p| p.display().to_string())
}

/// Shows the clip just saved in Finder.
#[tauri::command]
pub fn reveal_clip(path: String) -> Result<(), String> {
    let last = LAST.lock().map_err(|e| e.to_string())?;
    if last.as_ref().is_none_or(|p| p.display().to_string() != path) {
        return Err("not a clip".into());
    }
    std::process::Command::new("open").arg("-R").arg(path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clip_gets_its_own_file_and_a_plain_name() {
        let dir = std::env::temp_dir().join(format!("exa-clip-{}", uuid::Uuid::new_v4()));
        let mut last = None;
        let one = write_piece(&dir, "locks.mp4", b"ab", true, &mut last).unwrap();
        assert_eq!(write_piece(&dir, "locks.mp4", b"c", false, &mut last).unwrap(), one);
        assert_eq!(fs::read(&one).unwrap(), b"abc");
        let two = write_piece(&dir, "locks.mp4", b"d", true, &mut last).unwrap();
        assert!(two.ends_with("locks-2.mp4"));
        assert_eq!(fs::read(&one).unwrap(), b"abc");
        for bad in ["../x.mp4", "x.sh", ".mp4", "a/b.gif", "x"] {
            assert!(write_piece(&dir, bad, b"d", true, &mut last).is_err(), "{bad}");
        }
        fs::remove_dir_all(dir).unwrap();
    }
}
