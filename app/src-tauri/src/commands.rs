//! Commands the workspace windows call.

use crate::router::Router;
use crate::{chrome, store, thumbs, windows};
use serde_json::Value;
use tauri::{AppHandle, Manager, State, WebviewWindow};

/// A workspace window answers a request it was sent.
#[tauri::command]
pub fn respond(window: WebviewWindow, router: State<Router>, id: String, body: Value) {
    router.respond(window.label(), &id, body);
}

/// A workspace window is listening for requests; show it and flush its queue.
#[tauri::command]
pub fn ready(app: AppHandle, window: WebviewWindow, router: State<Router>) {
    router.ready(&app, window.label());
    windows::reveal(&window);
}

/// A workspace window now shows this workspace (after reopening or replacing).
#[tauri::command]
pub fn bind(window: WebviewWindow, router: State<Router>, workspace: String) {
    router.bind(window.label(), &workspace);
}

#[tauri::command]
pub fn save_workspace(document: Value) -> Result<(), String> {
    store::save_workspace(&document)
}

#[tauri::command]
pub fn load_workspace(id: String) -> Result<Value, String> {
    store::load_workspace(&id)
}

/// Every saved lesson document, for home.
#[tauri::command]
pub fn list_workspaces() -> Vec<Value> {
    store::list_workspaces()
}

/// The learner deleted a lesson on home (after confirming).
#[tauri::command]
pub fn delete_workspace(id: String) -> Result<(), String> {
    store::delete_workspace(&id)
}

/// A lesson window saves a small picture of its visual, in the theme it shows, for home.
#[tauri::command]
pub fn save_thumbnail(id: String, theme: String, image: Vec<u8>) -> Result<(), String> {
    thumbs::save(&id, &theme, &image)
}

/// A lesson's thumbnail in one theme, as raw bytes (an ArrayBuffer in the webview).
#[tauri::command]
pub fn load_thumbnail(id: String, theme: String) -> Result<tauri::ipc::Response, String> {
    thumbs::load(&id, &theme).map(tauri::ipc::Response::new)
}

/// Adds a piece to a recording the learner pressed a button to keep. The bytes are the request's
/// body; its name and whether it starts the file are headers.
#[tauri::command]
pub fn keep_recording(request: tauri::ipc::Request) -> Result<String, String> {
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).unwrap_or_default();
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.clone(),
        tauri::ipc::InvokeBody::Json(body) => serde_json::from_value(body.clone()).map_err(|e| e.to_string())?,
    };
    store::keep_recording(header("name"), &bytes, header("first") == "1")
}

/// Every thumbnail: its lesson, theme, and when it was made.
#[tauri::command]
pub fn list_thumbnails() -> Vec<thumbs::Thumb> {
    thumbs::list()
}

#[tauri::command]
pub fn load_settings() -> Value {
    store::load_settings()
}

#[tauri::command]
pub fn save_settings(settings: Value) -> Result<(), String> {
    store::save_settings(&settings)
}

/// Home is drawn and ready: show it.
#[tauri::command]
pub fn home_ready(window: WebviewWindow) {
    windows::reveal(&window);
}

/// Home opens a lesson in its own place, and steps aside.
#[tauri::command]
pub fn open_from_home(app: AppHandle, window: WebviewWindow, router: State<Router>, id: String) -> Result<(), String> {
    let place = windows::place_of(&window);
    let label = router.open_saved(&app, &id)?;
    if let (Some(p), Some(lesson)) = (place, app.get_webview_window(&label)) {
        windows::put(&lesson, p);
    }
    window.close().map_err(|e| e.to_string())
}

/// A lesson window goes back to home, which takes its place. The lesson is saved; an agent's
/// next request for it reopens it (see Router::target_for_workspace).
#[tauri::command]
pub fn go_home(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    windows::show_home(&app, windows::place_of(&window)).map_err(|e| e.to_string())?;
    window.close().map_err(|e| e.to_string())
}

/// The pointer is over the header (or left it): fade the window buttons in or out with it.
/// `centre`: the middle of the page's title, in points from the window's top; the buttons line up with it.
/// Returns where the buttons end, so the header's title starts clear of them.
#[tauri::command]
pub async fn window_controls(window: WebviewWindow, shown: bool, centre: Option<f64>) -> Option<f64> {
    chrome::set_controls_at(&window, shown, true, centre).await.ok()
}
