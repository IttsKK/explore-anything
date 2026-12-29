//! `explore-anything://` links, from a browser, a chat, or another app (macOS hands them to us as Opened events).
//!
//! Only two links exist: `explore-anything://open` shows home, and `explore-anything://open/<id>` opens one lesson, where
//! `<id>` is exactly `ws-` and 32 lowercase hex digits. Nothing else in a link is read: no hosts,
//! keys, paths, commands or options, so a web page can't make the app do anything but show a lesson.
//!
//! A lesson saved here opens straight away. One that isn't is fetched only while remote access
//! is on (remote/accept.json exists): the installed server's `fetch-draft <id>` copies it from
//! the agent's computer and saves it here. It runs with the node recorded at install, never
//! through a shell, and off the UI thread. If it fails, a native alert says so and offers to retry.

mod fetch;
#[cfg(test)]
mod tests;

use crate::router::Router;
use crate::{store, windows};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

/// The scheme the bundle registers (Info.plist). A test build may register another, so it never
/// takes links meant for a real install; nothing at run time can change it.
pub const SCHEME: &str = match option_env!("EXPLORE_URL_SCHEME") {
    Some(s) => s,
    None => "explore-anything",
};

/// A lesson id in a link: `ws-` and 32 lowercase hex digits, nothing more.
const ID_HEX: usize = 32;

/// At most this many links from one Opened event: one click opens one lesson.
const MAX_PER_EVENT: usize = 4;

#[derive(Debug, PartialEq, Eq)]
pub enum Link {
    Home,
    Lesson(String),
}

pub fn is_lesson_id(id: &str) -> bool {
    id.len() == 3 + ID_HEX
        && id.starts_with("ws-")
        && id.bytes().skip(3).all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Reads a link strictly. Anything but `explore-anything://open` or `explore-anything://open/<id>` exactly is refused:
/// no query, fragment, user, port, extra path or encoded characters.
pub fn parse(url: &str) -> Option<Link> {
    let (scheme, rest) = url.split_once("://")?;
    if !scheme.eq_ignore_ascii_case(SCHEME) {
        return None;
    }
    let rest = rest.strip_prefix("open")?;
    if rest.is_empty() {
        return Some(Link::Home);
    }
    let id = rest.strip_prefix('/')?;
    is_lesson_id(id).then(|| Link::Lesson(id.to_string()))
}

/// Lessons being fetched now, so a double click doesn't fetch twice.
#[derive(Default)]
pub struct Fetching(Mutex<HashSet<String>>);

/// A lesson link has arrived. At launch macOS can deliver it before setup runs, and then
/// setup doesn't show home: the link's lesson is what you asked for.
static LESSON_LINK: AtomicBool = AtomicBool::new(false);

pub fn lesson_link_arrived() -> bool {
    LESSON_LINK.load(Ordering::SeqCst)
}

/// The links in one macOS Opened event. Never panics, never blocks: a fetch runs on its own thread.
pub fn opened(app: &AppHandle, urls: &[tauri::Url]) {
    for url in urls.iter().take(MAX_PER_EVENT) {
        handle(app, url.as_str());
    }
}

pub fn handle(app: &AppHandle, url: &str) {
    match parse(url) {
        // Other schemes (a file opened with the app) aren't links; leave them be.
        None if !url.to_ascii_lowercase().starts_with(&format!("{SCHEME}:")) => {}
        None => alert(app, "This isn't a lesson link Explore Anything can open.", &format!("Lesson links look like {SCHEME}://open/ws-… . Ask your agent for a fresh one.")),
        Some(Link::Home) => {
            if let Err(e) = windows::show_home(app, None) {
                eprintln!("exa: could not show home: {e}");
            }
        }
        Some(Link::Lesson(id)) => {
            LESSON_LINK.store(true, Ordering::SeqCst);
            open_lesson(app, id)
        }
    }
}

fn open_lesson(app: &AppHandle, id: String) {
    if store::workspace_exists(&id) {
        return show_lesson(app, &id);
    }
    let dir = store::home_dir();
    if !fetch::remote_on(&dir) {
        return alert(
            app,
            "This lesson isn't on this Mac.",
            "It was made on another computer. Turn on remote access here (npx explore-anything remote on) so Explore Anything can fetch it, then open the link again.",
        );
    }
    if !app.state::<Fetching>().0.lock().unwrap().insert(id.clone()) {
        return; // already on its way
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let result = fetch::fetch_draft(&dir, &id, fetch::TIMEOUT);
        app.state::<Fetching>().0.lock().unwrap().remove(&id);
        let main = app.clone();
        let _ = app.run_on_main_thread(move || match result {
            Ok(()) if store::workspace_exists(&id) => show_lesson(&main, &id),
            Ok(()) => offer_retry(&main, id, "The fetch finished but saved no lesson.".into()),
            Err(why) => offer_retry(&main, id, why),
        });
    });
}

/// Opens or focuses the lesson. Home, if it's still loading from a launch by this link, steps aside.
fn show_lesson(app: &AppHandle, id: &str) {
    if let Err(e) = app.state::<Router>().open_saved(app, id) {
        return alert(app, "Explore Anything couldn't open this lesson.", &e);
    }
    if let Some(home) = app.get_webview_window(windows::HOME) {
        if !home.is_visible().unwrap_or(true) {
            let _ = home.close();
        }
    }
}

fn offer_retry(app: &AppHandle, id: String, why: String) {
    let retry = app.clone();
    app.dialog()
        .message(format!("Explore Anything couldn't fetch this lesson from your agent's computer.\n\n{why}"))
        .title("Couldn't open the lesson")
        .kind(MessageDialogKind::Error)
        .buttons(MessageDialogButtons::OkCancelCustom("Try Again".into(), "Cancel".into()))
        .show(move |try_again| {
            if try_again {
                let app = retry.clone();
                let _ = retry.run_on_main_thread(move || open_lesson(&app, id));
            }
        });
}

fn alert(app: &AppHandle, title: &str, detail: &str) {
    app.dialog().message(detail).title(title).kind(MessageDialogKind::Warning).show(|_| {});
}
