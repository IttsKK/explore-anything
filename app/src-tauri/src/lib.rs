//! Explore Anything desktop app: a thin shell. Agents open workspace windows through the
//! bridge; opening the app yourself (or its dock icon) shows home: your lessons.
//! Workspace logic lives in the webviews; Rust bridges and persists.

mod bridge;
mod chrome;
mod clip;
mod remote;
mod commands;
mod deeplink;
mod router;
mod store;
mod thumbs;
mod windows;

use router::Router;
use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_window_state::StateFlags;

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if !args.iter().any(|a| a == "--background") {
                show_home(app);
            }
        }))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                // All workspace windows share one remembered size and position, and only that:
                // the look (decorations, visibility) is always the app's own.
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION)
                .map_label(|label| if windows::is_workspace(label) { "workspace" } else { label })
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .manage(Router::default())
        .manage(deeplink::Fetching::default())
        .invoke_handler(tauri::generate_handler![
            commands::respond,
            commands::ready,
            commands::bind,
            commands::save_workspace,
            commands::load_workspace,
            commands::window_controls,
            commands::list_workspaces,
            commands::delete_workspace,
            commands::save_thumbnail,
            commands::load_thumbnail,
            commands::list_thumbnails,
            commands::keep_recording,
            clip::snap,
            clip::save_clip,
            clip::reveal_clip,
            commands::load_settings,
            commands::save_settings,
            commands::home_ready,
            commands::open_from_home,
            commands::go_home,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(e) = bridge::serve(handle).await {
                    eprintln!("exa: bridge stopped: {e}");
                }
            });
            // Agents on other computers, only while remote access is on.
            tauri::async_runtime::spawn(remote::watch(app.handle().clone()));
            // Started by an agent, the app waits in the background; started by you, it shows home,
            // unless a lesson link started it (that lesson opens instead).
            if !std::env::args().any(|a| a == "--background") && !deeplink::lesson_link_arrived() {
                show_home(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Destroyed = event {
                window.app_handle().state::<Router>().closed(window.label());
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Explore Anything");

    app.run(|app, event| match event {
        // Stay running with no windows so agents can still open workspaces.
        RunEvent::ExitRequested { api, code: None, .. } => api.prevent_exit(),
        RunEvent::Exit => store::remove_runtime(),
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { has_visible_windows: false, .. } => show_home(app),
        // explore-anything:// links, at launch or while running (registered in Info.plist).
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => deeplink::opened(app, &urls),
        _ => {}
    });
}

/// Opening the app yourself shows home: your lessons, to go back to, and settings.
fn show_home(app: &tauri::AppHandle) {
    if let Err(e) = windows::show_home(app, None) {
        eprintln!("exa: could not show home: {e}");
    }
}
