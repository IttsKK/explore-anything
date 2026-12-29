//! Remote access: lets agents on other computers open lessons here.
//!
//! Off unless ~/.explore-anything/remote/accept.json exists (`npx explore-anything remote on` writes it,
//! `remote off` deletes it). While it exists, the app also listens on its host and
//! port for the same envelopes as the local bridge, with its own token. The file is
//! checked every few seconds, so turning access on or off needs no restart, and a
//! host that isn't up yet (Tailscale still connecting) is retried.

use crate::bridge;
use crate::store;
use serde::Deserialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::AppHandle;
use tokio::net::TcpListener;

#[derive(Deserialize, PartialEq, Clone, Debug)]
struct Accept {
    host: String,
    port: u16,
    token: String,
}

fn read() -> Option<Accept> {
    let text = std::fs::read_to_string(store::home_dir().join("remote").join("accept.json")).ok()?;
    let accept: Accept = serde_json::from_str(&text).ok()?;
    // A short token is too easy to guess from another computer.
    (accept.token.len() >= 32).then_some(accept)
}

pub async fn watch(app: AppHandle) {
    let mut current: Option<(Accept, tauri::async_runtime::JoinHandle<()>, Arc<AtomicBool>)> = None;
    loop {
        let wanted = read();
        let running = current.as_ref().map(|(a, _, alive)| (a.clone(), alive.load(Ordering::Relaxed)));
        let keep = matches!((&wanted, &running), (Some(w), Some((a, true))) if w == a);
        if !keep {
            if let Some((_, task, _)) = current.take() {
                task.abort();
            }
            if let Some(accept) = wanted {
                let alive = Arc::new(AtomicBool::new(true));
                let task = tauri::async_runtime::spawn(listen(app.clone(), accept.clone(), alive.clone()));
                current = Some((accept, task, alive));
            }
        }
        tokio::time::sleep(Duration::from_secs(3)).await;
    }
}

async fn listen(app: AppHandle, accept: Accept, alive: Arc<AtomicBool>) {
    let listener = match TcpListener::bind((accept.host.as_str(), accept.port)).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("exa: remote access can't listen on {}:{}: {e}", accept.host, accept.port);
            alive.store(false, Ordering::Relaxed);
            return;
        }
    };
    while let Ok((stream, _)) = listener.accept().await {
        tauri::async_runtime::spawn(bridge::connection(app.clone(), stream, accept.token.clone()));
    }
    alive.store(false, Ordering::Relaxed);
}
