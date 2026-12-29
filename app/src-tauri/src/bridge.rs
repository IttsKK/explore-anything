//! Local WebSocket bridge for MCP servers.
//!
//! Binds 127.0.0.1 on a free port and writes ~/.explore-anything/runtime.json with the port
//! and a random token. Clients connect to ws://127.0.0.1:{port}/?token={token}
//! and exchange JSON envelopes `{id, body}`. Browsers are refused (they send an
//! Origin header), so web pages can't drive the app.

use crate::router::{Reply, Router};
use crate::store;
use futures_util::{SinkExt, StreamExt};
use tauri::{AppHandle, Manager};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::handshake::server::{ErrorResponse, Request, Response};
use tokio_tungstenite::tungstenite::http;
use tokio_tungstenite::tungstenite::Message;

pub async fn serve(app: AppHandle) -> std::io::Result<()> {
    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let port = listener.local_addr()?.port();
    let token = uuid::Uuid::new_v4().simple().to_string();
    store::write_runtime(port, &token)?;
    loop {
        let (stream, _) = listener.accept().await?;
        tauri::async_runtime::spawn(connection(app.clone(), stream, token.clone()));
    }
}

fn reject(status: u16, why: &str) -> ErrorResponse {
    let mut response = http::Response::new(Some(why.to_string()));
    *response.status_mut() = http::StatusCode::from_u16(status).unwrap_or(http::StatusCode::FORBIDDEN);
    response
}

fn authorize(request: &Request, token: &str) -> Result<(), ErrorResponse> {
    if request.headers().contains_key(http::header::ORIGIN) {
        return Err(reject(403, "browsers may not connect"));
    }
    let query = request.uri().query().unwrap_or("");
    let ok = query.split('&').any(|pair| pair.strip_prefix("token=") == Some(token));
    if ok { Ok(()) } else { Err(reject(401, "bad token")) }
}

/// One agent's connection: from this computer, or from another (remote.rs), each with its own token.
pub(crate) async fn connection(app: AppHandle, stream: TcpStream, token: String) {
    let callback = |request: &Request, response: Response| authorize(request, &token).map(|_| response);
    let Ok(socket) = tokio_tungstenite::accept_hdr_async(stream, callback).await else { return };
    let (mut sink, mut source) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();

    let writer = tauri::async_runtime::spawn(async move {
        while let Some(text) = rx.recv().await {
            if sink.send(Message::text(text)).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(message)) = source.next().await {
        match message {
            Message::Text(text) => app.state::<Router>().dispatch(&app, text.as_str(), Reply { tx: tx.clone() }),
            Message::Close(_) => break,
            _ => {}
        }
    }
    drop(tx);
    let _ = writer.await;
}
