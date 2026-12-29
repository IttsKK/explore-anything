//! Workspace windows: transparent, with no title bar, so the page draws its own
//! rounded card and header. The real macOS buttons sit inside that header and
//! only appear when you hover it. It should feel like the AI opened a small
//! workspace beside you, not like another app.

use serde_json::json;
use std::time::Duration;
use crate::chrome;
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, TitleBarStyle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const WORKSPACE_SIZE: (f64, f64) = (880.0, 620.0);
const EDGE_MARGIN: f64 = 24.0;

/// Home: your lessons and settings, shown when you open Explore Anything yourself. There's only one.
pub const HOME: &str = "home";

pub fn is_workspace(label: &str) -> bool {
    label.starts_with("ws-")
}

/// Where a window sits and how big it is, so the window that replaces it takes its place.
#[derive(Clone, Copy)]
pub struct Place {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

pub fn place_of(window: &WebviewWindow) -> Option<Place> {
    let scale = window.scale_factor().ok()?;
    let pos = window.outer_position().ok()?.to_logical::<f64>(scale);
    let size = window.inner_size().ok()?.to_logical::<f64>(scale);
    Some(Place { x: pos.x, y: pos.y, w: size.width, h: size.height })
}

pub fn put(window: &WebviewWindow, place: Place) {
    let _ = window.set_size(LogicalSize::new(place.w, place.h));
    let _ = window.set_position(LogicalPosition::new(place.x, place.y));
}

pub fn new_workspace_label() -> String {
    format!("ws-{}", &uuid::Uuid::new_v4().simple().to_string()[..10])
}

/// Launch parameters are injected as a global rather than a query string.
fn launch_script(params: serde_json::Value) -> String {
    format!("window.__EXA_LAUNCH__ = {params};")
}

fn builder<'a>(app: &'a AppHandle, label: &str, params: serde_json::Value) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title("Explore Anything")
        .title_bar_style(TitleBarStyle::Overlay)
        .hidden_title(true)
        .transparent(true)
        .shadow(true)
        .initialization_script(launch_script(params))
}

/// Right edge of the monitor under the cursor, vertically centred.
fn default_position(app: &AppHandle) -> Option<(f64, f64)> {
    let cursor = app.cursor_position().ok()?;
    let monitor = app.monitor_from_point(cursor.x, cursor.y).ok().flatten().or_else(|| app.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor();
    let pos = monitor.position().to_logical::<f64>(scale);
    let size = monitor.size().to_logical::<f64>(scale);
    let (w, h) = WORKSPACE_SIZE;
    Some((pos.x + size.width - w - EDGE_MARGIN, pos.y + ((size.height - h) / 2.0).max(EDGE_MARGIN)))
}

/// Creates a hidden workspace window. It's shown once its page says it's ready
/// (no flash of an empty frame); a fallback shows it anyway after a moment.
pub fn create_workspace(app: &AppHandle, label: &str, session: Option<&str>, workspace: Option<&str>) -> tauri::Result<WebviewWindow> {
    let (w, h) = WORKSPACE_SIZE;
    let mut b = builder(app, label, json!({ "view": "workspace", "session": session, "workspace": workspace }))
        .inner_size(w, h)
        .min_inner_size(380.0, 320.0)
        .visible(false);
    if let Some((x, y)) = default_position(app) {
        b = b.position(x, y);
    }
    let window = b.build()?;
    let _ = chrome::set_controls(&window, false, false);
    show_soon(&window);
    Ok(window)
}

/// Shows home, in `place` if given (the window it replaces), else where workspaces open.
/// Hidden until its page is ready, like a workspace window. Its window buttons always show.
pub fn show_home(app: &AppHandle, place: Option<Place>) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(HOME) {
        if let Some(p) = place {
            put(&window, p);
        }
        reveal(&window);
        return Ok(());
    }
    let (w, h) = WORKSPACE_SIZE;
    let mut b = builder(app, HOME, json!({ "view": "home" })).inner_size(w, h).min_inner_size(380.0, 320.0).visible(false);
    if let Some((x, y)) = default_position(app) {
        b = b.position(x, y);
    }
    let window = b.build()?;
    if let Some(p) = place {
        put(&window, p);
    }
    let _ = chrome::set_controls(&window, true, false);
    show_soon(&window);
    Ok(())
}

/// Shows the window after a moment if its page never says it's ready.
fn show_soon(window: &WebviewWindow) {
    let fallback = window.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(2500)).await;
        if !fallback.is_visible().unwrap_or(true) {
            let _ = fallback.show();
        }
    });
}

pub fn reveal(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}
