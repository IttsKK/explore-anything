//! Routes requests from MCP servers to the right workspace window and replies back.
//!
//! open_workspace routes by session (one workspace window per agent session);
//! every other op routes by workspace id. Windows receive requests as events
//! once they've signalled ready, and answer through the `respond` command.

mod delivery;
#[cfg(test)]
mod tests;

use crate::{store, windows};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tokio::sync::mpsc::UnboundedSender;


/// Where a reply goes: the client's channel and the id it used.
#[derive(Clone)]
pub struct Reply {
    pub tx: UnboundedSender<String>,
}

impl Reply {
    pub fn send(&self, id: &Value, body: Value) {
        let _ = self.tx.send(json!({ "id": id, "body": body }).to_string());
    }
}

struct Pending {
    reply: Reply,
    client_id: Value,
    label: String,
    op: String,
}

#[derive(Default)]
struct Slot {
    ready: bool,
    queue: Vec<Value>,
}

#[derive(Default)]
struct Inner {
    sessions: HashMap<String, String>,
    workspaces: HashMap<String, String>,
    windows: HashMap<String, Slot>,
    pending: HashMap<String, Pending>,
}

#[derive(Default)]
pub struct Router {
    inner: Mutex<Inner>,
}

/// The answer for a request about a lesson no window shows.
pub(crate) fn closed_lesson(workspace: &str) -> Value {
    if store::workspace_exists(workspace) {
        error("not_found", format!("The lesson \"{workspace}\" isn't open: the learner closed it or went back to their lessons. If they want to carry on with it, reopen it with open_lesson (workspace: \"{workspace}\") first."))
    } else {
        error("not_found", format!("No lesson \"{workspace}\". Start one with open_lesson, or find a saved one with find_lessons."))
    }
}

pub fn error(code: &str, message: impl Into<String>) -> Value {
    json!({ "ok": false, "error": { "code": code, "message": message.into() } })
}

impl Router {
    /// Handles one raw frame from an MCP server.
    pub fn dispatch(&self, app: &AppHandle, raw: &str, reply: Reply) {
        let Ok(envelope) = serde_json::from_str::<Value>(raw) else {
            return reply.send(&Value::Null, error("invalid", "frame is not JSON"));
        };
        let id = envelope.get("id").cloned().unwrap_or(Value::Null);
        let body = envelope.get("body").cloned().unwrap_or(Value::Null);
        let op = body.get("op").and_then(Value::as_str).unwrap_or("").to_string();
        let target = match op.as_str() {
            "" => return reply.send(&id, error("invalid", "request has no op")),
            "ping" => return reply.send(&id, json!({ "ok": true, "result": { "version": env!("CARGO_PKG_VERSION") } })),
            // Saved lessons are the app's to list, not any one window's.
            "list_lessons" => return reply.send(&id, json!({ "ok": true, "result": { "documents": store::list_workspaces() } })),
            "open_workspace" => self.target_for_session(app, &body),
            _ => self.target_for_workspace(app, &body),
        };
        match target {
            Ok(label) => self.forward(app, label, op, id, body, reply),
            Err(body) => reply.send(&id, body),
        }
    }

    fn open_label(&self, app: &AppHandle, label: &str) -> bool {
        self.inner.lock().unwrap().windows.contains_key(label) && app.get_webview_window(label).is_some()
    }

    fn target_for_session(&self, app: &AppHandle, body: &Value) -> Result<String, Value> {
        let session = body.get("session").and_then(Value::as_str).unwrap_or("default").to_string();
        let reopen = body.get("workspace").and_then(Value::as_str);
        let existing = {
            let inner = self.inner.lock().unwrap();
            reopen.and_then(|w| inner.workspaces.get(w)).or_else(|| inner.sessions.get(&session)).cloned()
        };
        if let Some(label) = existing.filter(|l| self.open_label(app, l)) {
            self.inner.lock().unwrap().sessions.insert(session, label.clone());
            return Ok(label);
        }
        let label = windows::new_workspace_label();
        self.track(&label);
        windows::create_workspace(app, &label, Some(&session), None).map_err(|e| error("internal", e.to_string()))?;
        self.inner.lock().unwrap().sessions.insert(session, label.clone());
        Ok(label)
    }

    fn target_for_workspace(&self, app: &AppHandle, body: &Value) -> Result<String, Value> {
        let Some(workspace) = body.get("workspace").and_then(Value::as_str) else {
            return Err(error("invalid", "request has no workspace id"));
        };
        let existing = self.inner.lock().unwrap().workspaces.get(workspace).cloned();
        if let Some(label) = existing.filter(|l| self.open_label(app, l)) {
            return Ok(label);
        }
        // Only open_workspace (an agent opening a lesson) or home opens windows. A request for a
        // lesson that isn't on screen answers with what to do instead of popping one up.
        Err(closed_lesson(workspace))
    }

    /// Opens (or focuses) a window showing a saved workspace.
    pub fn open_saved(&self, app: &AppHandle, workspace: &str) -> Result<String, String> {
        let existing = self.inner.lock().unwrap().workspaces.get(workspace).cloned();
        if let Some(label) = existing.filter(|l| self.open_label(app, l)) {
            if let Some(w) = app.get_webview_window(&label) {
                windows::reveal(&w);
            }
            return Ok(label);
        }
        let label = windows::new_workspace_label();
        self.track(&label);
        windows::create_workspace(app, &label, None, Some(workspace)).map_err(|e| e.to_string())?;
        self.inner.lock().unwrap().workspaces.insert(workspace.to_string(), label.clone());
        Ok(label)
    }

    fn track(&self, label: &str) {
        self.inner.lock().unwrap().windows.entry(label.to_string()).or_default();
    }
}
