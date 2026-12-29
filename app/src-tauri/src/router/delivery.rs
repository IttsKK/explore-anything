//! Delivering requests to windows: queueing until ready, timeouts, replies, cleanup.

use super::{error, Pending, Reply, Router};
use serde_json::{json, Value};
use std::time::Duration;
use tauri::{AppHandle, Emitter, EventTarget, Manager};

const REQUEST_EVENT: &str = "explore-anything://request";

/// Sends a request to one window's page and no other. A plain `emit_to(label)` also reaches
/// every listener registered with the default `Any` target, in every window: with two lesson
/// windows open, both handled each request (two lessons from one open_lesson, and whichever
/// answered first won). Pages listen with their own WebviewWindow target to match.
fn deliver(app: &AppHandle, label: &str, message: Value) {
    let _ = app.emit_to(EventTarget::webview_window(label), REQUEST_EVENT, message);
}

const TIMEOUT: Duration = Duration::from_secs(30);

impl Router {
    pub(super) fn forward(&self, app: &AppHandle, label: String, op: String, client_id: Value, body: Value, reply: Reply) {
        let internal = uuid::Uuid::new_v4().simple().to_string();
        let message = json!({ "id": internal, "body": body });
        let deliver_now = {
            let mut inner = self.inner.lock().unwrap();
            inner.pending.insert(internal.clone(), Pending { reply, client_id, label: label.clone(), op });
            let slot = inner.windows.entry(label.clone()).or_default();
            if !slot.ready {
                slot.queue.push(message.clone());
            }
            slot.ready
        };
        if deliver_now {
            deliver(app, &label, message);
        }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(TIMEOUT).await;
            let router = app.state::<Router>();
            router.finish(&internal, error("unavailable", "The workspace window didn't answer in time."));
        });
    }

    /// A window answered a request. Only the window it was sent to can answer it: anything
    /// else (a duplicate delivery, a stray page) is ignored rather than completing it wrongly.
    pub fn respond(&self, label: &str, internal: &str, body: Value) {
        let ours = self.inner.lock().unwrap().pending.get(internal).is_some_and(|p| p.label == label);
        if ours {
            self.finish(internal, body);
        } else {
            eprintln!("exa: ignored an answer from {label} to a request it wasn't sent");
        }
    }

    /// Completes a pending request with the webview's (or a fallback) response.
    pub fn finish(&self, internal: &str, body: Value) {
        let Some(pending) = self.inner.lock().unwrap().pending.remove(internal) else { return };
        if pending.op == "open_workspace" && body.get("ok") == Some(&Value::Bool(true)) {
            if let Some(ws) = body.pointer("/result/workspace").and_then(Value::as_str) {
                self.bind(&pending.label, ws);
            }
        }
        pending.reply.send(&pending.client_id, body);
    }

    /// The window is now showing this workspace.
    pub fn bind(&self, label: &str, workspace: &str) {
        let mut inner = self.inner.lock().unwrap();
        inner.workspaces.retain(|_, l| l != label);
        inner.workspaces.insert(workspace.to_string(), label.to_string());
    }

    /// The window's page is listening; flush anything queued for it.
    pub fn ready(&self, app: &AppHandle, label: &str) {
        let queued = {
            let mut inner = self.inner.lock().unwrap();
            let slot = inner.windows.entry(label.to_string()).or_default();
            slot.ready = true;
            std::mem::take(&mut slot.queue)
        };
        for message in queued {
            deliver(app, label, message);
        }
    }

    /// The window is gone: forget it and fail anything still waiting on it.
    pub fn closed(&self, label: &str) {
        let orphaned: Vec<Pending> = {
            let mut inner = self.inner.lock().unwrap();
            inner.windows.remove(label);
            inner.sessions.retain(|_, l| l != label);
            inner.workspaces.retain(|_, l| l != label);
            let ids: Vec<String> = inner.pending.iter().filter(|(_, p)| p.label == label).map(|(k, _)| k.clone()).collect();
            ids.iter().filter_map(|k| inner.pending.remove(k)).collect()
        };
        for p in orphaned {
            p.reply.send(&p.client_id, error("unavailable", "The workspace window was closed."));
        }
    }
}
