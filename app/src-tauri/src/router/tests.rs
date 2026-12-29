//! The router's bookkeeping, without windows.

use super::{Pending, Reply, Router};
use serde_json::{json, Value};
use tokio::sync::mpsc;

/// A request sent to window `label`, and the channel its reply comes back on.
fn pending(router: &Router, label: &str, op: &str) -> mpsc::UnboundedReceiver<String> {
    let (tx, rx) = mpsc::unbounded_channel();
    let request = Pending { reply: Reply { tx }, client_id: json!("client-1"), label: label.into(), op: op.into() };
    router.inner.lock().unwrap().pending.insert("req-1".into(), request);
    rx
}

fn opened(workspace: &str) -> Value {
    json!({ "ok": true, "result": { "workspace": workspace } })
}

#[test]
fn only_the_window_a_request_was_sent_to_can_answer_it() {
    let router = Router::default();
    let mut replies = pending(&router, "ws-a", "open_workspace");
    // Another window got the request too (the duplicate delivery behind two lessons from one
    // open_lesson): its answer must not complete the request or bind its lesson to ws-a.
    router.respond("ws-b", "req-1", opened("ws-from-b"));
    assert!(replies.try_recv().is_err());
    assert!(router.inner.lock().unwrap().workspaces.is_empty());

    router.respond("ws-a", "req-1", opened("ws-from-a"));
    let reply: Value = serde_json::from_str(&replies.try_recv().unwrap()).unwrap();
    assert_eq!(reply["body"]["result"]["workspace"], "ws-from-a");
    assert_eq!(router.inner.lock().unwrap().workspaces.get("ws-from-a").map(String::as_str), Some("ws-a"));
}

#[test]
fn a_request_is_answered_once() {
    let router = Router::default();
    let mut replies = pending(&router, "ws-a", "read_activity");
    router.respond("ws-a", "req-1", json!({ "ok": true, "result": 1 }));
    router.respond("ws-a", "req-1", json!({ "ok": true, "result": 2 }));
    assert!(replies.try_recv().is_ok());
    assert!(replies.try_recv().is_err());
}
