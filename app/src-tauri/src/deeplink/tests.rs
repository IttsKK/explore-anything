//! Links are read strictly, and fetching runs only the installed node, as recorded.

use super::fetch::{fetch_draft, last_line, remote_on, trusted_node};
use super::{parse, Link, SCHEME};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

const ID: &str = "ws-0123456789abcdef0123456789abcdef";

fn link(rest: &str) -> String {
    format!("{SCHEME}://{rest}")
}

#[test]
fn reads_the_two_links() {
    assert_eq!(parse(&link("open")), Some(Link::Home));
    assert_eq!(parse(&link(&format!("open/{ID}"))), Some(Link::Lesson(ID.into())));
    assert_eq!(parse(&format!("{}://open", SCHEME.to_uppercase())), Some(Link::Home));
}

#[test]
fn refuses_everything_else() {
    let bad = [
        "open/".to_string(),
        "open//".into(),
        format!("open/{ID}/"),
        format!("open/{ID}?host=evil.example"),
        format!("open/{ID}#x"),
        format!("open?id={ID}"),
        "open/ws-0123456789ABCDEF0123456789abcdef".into(), // uppercase
        "open/ws-0123456789abcdef0123456789abcde".into(),  // 31 hex
        "open/ws-0123456789abcdef0123456789abcdef0".into(), // 33 hex
        "open/ws-0123456789abcdeg0123456789abcdef".into(), // not hex
        "open/ws-..%2f..%2f0123456789abcdef01234567".into(),
        "open/../../etc/passwd".into(),
        "open/ws-0123456789abcdef0123456789abcdef/fetch".into(),
        format!("user@open/{ID}"),
        format!("open:22/{ID}"),
        format!("opener/{ID}"),
        format!("run/{ID}"),
        String::new(),
    ];
    for rest in bad {
        assert_eq!(parse(&link(&rest)), None, "{rest:?}");
    }
    assert_eq!(parse(&format!("https://open/{ID}")), None);
    assert_eq!(parse(&format!("{SCHEME}:open/{ID}")), None);
    assert_eq!(parse("not a url"), None);
}

/// A throwaway Explore Anything folder with install.json pointing at a fake node (a shell script).
struct Home(PathBuf);

impl Home {
    fn new(name: &str, node_script: &str) -> Home {
        let dir = std::env::temp_dir().join(format!("exa-deeplink-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("bin")).unwrap();
        fs::write(dir.join("bin").join("server.mjs"), "// fake").unwrap();
        let node = dir.join("node");
        fs::write(&node, format!("#!/bin/sh\n{node_script}\n")).unwrap();
        set_mode(&node, 0o755);
        fs::write(dir.join("install.json"), serde_json::json!({ "node": node }).to_string()).unwrap();
        Home(dir)
    }
    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for Home {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn set_mode(path: &Path, mode: u32) {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap();
}

#[test]
fn fetch_runs_node_with_the_script_and_id_only() {
    // The fake node checks its arguments and environment, then saves the lesson as the real one would.
    let home = Home::new(
        "ok",
        r#"[ "$1" = "$EXPLORE_HOME/bin/server.mjs" ] && [ "$2" = fetch-draft ] && [ "$#" = 3 ] || { echo "bad args: $*" >&2; exit 9; }
mkdir -p "$EXPLORE_HOME/workspaces" && echo '{}' > "$EXPLORE_HOME/workspaces/$3.json""#,
    );
    fetch_draft(home.path(), ID, Duration::from_secs(10)).unwrap();
    assert!(home.path().join("workspaces").join(format!("{ID}.json")).is_file());
}

#[test]
fn a_failed_fetch_says_why() {
    let home = Home::new("fail", "echo 'progress…' >&2; echo 'ssh: connect to host mac: Connection refused' >&2; exit 2");
    let err = fetch_draft(home.path(), ID, Duration::from_secs(10)).unwrap_err();
    assert_eq!(err, "ssh: connect to host mac: Connection refused");
}

#[test]
fn a_stuck_fetch_is_stopped() {
    // Like ssh left running under node: it holds stderr open, and must not keep the fetch waiting.
    let home = Home::new("slow", "sleep 30 & sleep 30");
    let started = std::time::Instant::now();
    let err = fetch_draft(home.path(), ID, Duration::from_millis(300)).unwrap_err();
    assert!(err.contains("didn't answer in time"), "{err}");
    assert!(started.elapsed() < Duration::from_secs(5));
}

#[test]
fn only_a_lesson_id_is_ever_passed() {
    let home = Home::new("id", "exit 0");
    assert!(fetch_draft(home.path(), "--eval=1", Duration::from_secs(1)).is_err());
    assert!(fetch_draft(home.path(), "ws-x; rm -rf ~", Duration::from_secs(1)).is_err());
}

#[test]
fn node_must_be_the_installed_one() {
    let home = Home::new("node", "exit 0");
    assert!(trusted_node(home.path()).is_ok());

    // Relative paths would resolve against wherever the app runs.
    fs::write(home.path().join("install.json"), r#"{"node":"node"}"#).unwrap();
    assert!(trusted_node(home.path()).is_err());

    // Anyone else able to rewrite it could run code as you.
    fs::write(home.path().join("install.json"), serde_json::json!({ "node": home.path().join("node") }).to_string()).unwrap();
    set_mode(&home.path().join("node"), 0o777);
    assert!(trusted_node(home.path()).is_err());
    set_mode(&home.path().join("node"), 0o644);
    assert!(trusted_node(home.path()).is_err());

    fs::write(home.path().join("install.json"), r#"{"node":"/nonexistent/node"}"#).unwrap();
    assert!(trusted_node(home.path()).is_err());
    fs::remove_file(home.path().join("install.json")).unwrap();
    assert!(trusted_node(home.path()).is_err());
}

#[test]
fn needs_the_installed_server() {
    let home = Home::new("server", "exit 0");
    fs::remove_file(home.path().join("bin").join("server.mjs")).unwrap();
    let err = fetch_draft(home.path(), ID, Duration::from_secs(1)).unwrap_err();
    assert!(err.contains("server isn't installed"), "{err}");
}

#[test]
fn remote_access_is_the_accept_file() {
    let home = Home::new("remote", "exit 0");
    assert!(!remote_on(home.path()));
    fs::create_dir_all(home.path().join("remote")).unwrap();
    fs::write(home.path().join("remote").join("accept.json"), "{}").unwrap();
    assert!(remote_on(home.path()));
}

#[test]
fn last_line_is_short_and_printable() {
    assert_eq!(last_line("a\nb\n\n"), Some("b".into()));
    assert_eq!(last_line("  \n"), None);
    assert_eq!(last_line("x\u{1b}[31my").as_deref(), Some("x[31my"));
    assert_eq!(last_line(&"z".repeat(1000)).unwrap().len(), 300);
}
