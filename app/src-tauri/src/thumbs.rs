//! Lesson thumbnails: a small picture of a lesson's visual, saved beside it as
//! ~/.explore-anything/workspaces/<id>.thumb.<light|dark>.webp (or .jpg where the webview can't
//! make WebP). One per theme: the window saves the one it shows, and home picks the
//! one matching its own, so a dark home never shows a glaring white picture once
//! the lesson has been seen dark. A lesson without any (saved before thumbnails,
//! or never drawn) gets a plain tile on home instead.

use crate::store::{safe_id, workspace_exists, workspaces_dir};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::time::UNIX_EPOCH;

/// Thumbnails are a few kilobytes; anything near this is not one.
const MAX_BYTES: usize = 512 * 1024;
const KINDS: [&str; 3] = ["webp", "jpg", "png"];
const THEMES: [&str; 2] = ["light", "dark"];
const SUFFIX: &str = ".thumb.";

#[derive(Serialize, Debug, PartialEq)]
pub struct Thumb {
    pub id: String,
    pub theme: String,
    /// When it was made, in ms since 1970: home fetches only new or changed ones.
    pub saved: u64,
}

fn path(id: &str, theme: &str, kind: &str) -> PathBuf {
    workspaces_dir().join(format!("{id}{SUFFIX}{theme}.{kind}"))
}

fn theme_of(theme: &str) -> Result<&str, String> {
    THEMES.iter().find(|t| **t == theme).copied().ok_or_else(|| format!("unknown theme {theme:?}"))
}

/// What the bytes are, from their first few: only the image types a webview makes.
fn kind_of(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("webp"),
        [0xFF, 0xD8, 0xFF, ..] => Some("jpg"),
        [0x89, b'P', b'N', b'G', ..] => Some("png"),
        _ => None,
    }
}

/// Saves a lesson's thumbnail in one theme, replacing the one it had (in any format). Only for a saved lesson.
pub fn save(id: &str, theme: &str, bytes: &[u8]) -> Result<(), String> {
    let id = safe_id(id)?;
    let theme = theme_of(theme)?;
    if bytes.len() > MAX_BYTES {
        return Err("thumbnail too large".into());
    }
    let kind = kind_of(bytes).ok_or("thumbnail is not a WebP, JPEG or PNG image")?;
    if !workspace_exists(id) {
        return Err(format!("no saved workspace {id:?}"));
    }
    let target = path(id, theme, kind);
    let tmp = target.with_extension("tmp");
    fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, &target)).map_err(|e| e.to_string())?;
    for other in KINDS.iter().filter(|k| **k != kind) {
        let _ = fs::remove_file(path(id, theme, other));
    }
    Ok(())
}

/// The thumbnail's bytes in that theme, if the lesson has one.
pub fn load(id: &str, theme: &str) -> Result<Vec<u8>, String> {
    let (id, theme) = (safe_id(id)?, theme_of(theme)?);
    KINDS.iter().find_map(|k| fs::read(path(id, theme, k)).ok()).ok_or_else(|| format!("no {theme} thumbnail for {id:?}"))
}

/// Every thumbnail there is. One whose lesson is gone is left out.
pub fn list() -> Vec<Thumb> {
    let Ok(entries) = fs::read_dir(workspaces_dir()) else { return Vec::new() };
    entries
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().into_string().ok()?;
            let (id, rest) = name.rsplit_once(SUFFIX)?;
            let (theme, kind) = rest.split_once('.')?;
            if !KINDS.contains(&kind) || !THEMES.contains(&theme) || !workspace_exists(id) {
                return None;
            }
            let saved = e.metadata().ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
            Some(Thumb { id: id.to_string(), theme: theme.to_string(), saved })
        })
        .collect()
}

/// With its lesson (home deletes both).
pub fn remove(id: &str) {
    if let Ok(id) = safe_id(id) {
        for theme in THEMES {
            for kind in KINDS {
                let _ = fs::remove_file(path(id, theme, kind));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store;
    use serde_json::json;

    const WEBP: &[u8] = b"RIFF\x10\0\0\0WEBPVP8 tiny";
    const JPEG: &[u8] = &[0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3];

    fn listed(id: &str, theme: &str) -> Option<u64> {
        list().into_iter().find(|t| t.id == id && t.theme == theme).map(|t| t.saved)
    }

    /// One test, run in order: EXPLORE_HOME is process-wide.
    #[test]
    fn thumbnails_saved_missing_replaced_and_removed() {
        let home = std::env::temp_dir().join(format!("exa-thumbs-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        std::env::set_var("EXPLORE_HOME", &home);
        let doc = |id: &str| json!({ "format": "exa.workspace", "version": 2, "kits": {}, "workspace": { "id": id } });

        // Missing: a lesson saved before thumbnails has none, and home is told nothing about it.
        store::save_workspace(&doc("ws-a")).unwrap();
        assert!(load("ws-a", "light").is_err());
        assert!(list().is_empty());

        // Saved, one per theme.
        save("ws-a", "light", WEBP).unwrap();
        assert_eq!(load("ws-a", "light").unwrap(), WEBP);
        assert!(load("ws-a", "dark").is_err());
        save("ws-a", "dark", JPEG).unwrap();
        assert_eq!(load("ws-a", "dark").unwrap(), JPEG);
        let first = listed("ws-a", "light").unwrap();

        // Stale: a newer one replaces it, in whatever format the webview could make, and its time moves on.
        std::thread::sleep(std::time::Duration::from_millis(20));
        save("ws-a", "light", JPEG).unwrap();
        assert_eq!(load("ws-a", "light").unwrap(), JPEG);
        assert!(!path("ws-a", "light", "webp").exists());
        assert!(listed("ws-a", "light").unwrap() >= first);
        assert_eq!(list().len(), 2);

        // Refused: not an image, too big, no such lesson or theme, or a path for an id.
        assert!(save("ws-a", "light", b"<svg/>").is_err());
        assert!(save("ws-a", "light", &[WEBP, &vec![0u8; MAX_BYTES]].concat()).is_err());
        assert!(save("ws-none", "light", WEBP).is_err());
        assert!(save("ws-a", "sepia", WEBP).is_err());
        assert!(save("../ws-a", "light", WEBP).is_err());
        assert!(load("ws-a", "../x").is_err());

        // A thumbnail whose lesson is gone isn't listed; deleting a lesson deletes its thumbnails.
        store::save_workspace(&doc("ws-b")).unwrap();
        save("ws-b", "dark", WEBP).unwrap();
        fs::remove_file(workspaces_dir().join("ws-b.json")).unwrap();
        assert!(listed("ws-b", "dark").is_none());
        store::delete_workspace("ws-a").unwrap();
        assert!(load("ws-a", "light").is_err() && load("ws-a", "dark").is_err());
        assert!(list().is_empty());
        // Thumbnails aren't lessons: listing lessons never returns them.
        assert!(store::list_workspaces().is_empty());

        std::env::remove_var("EXPLORE_HOME");
        let _ = fs::remove_dir_all(&home);
    }
}
