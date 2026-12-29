//! Fetching a lesson that isn't saved here: runs the installed server's `fetch-draft <id>`.
//!
//! Everything about the command is fixed here: node is the absolute path recorded in
//! install.json at install, the script is `bin/server.mjs` under the Explore Anything folder, and the only
//! argument from outside is the lesson id, already checked by `is_lesson_id`. No shell runs it.

use super::is_lesson_id;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// Long enough for SSH to a sleeping laptop; past it the fetch is stopped and retry offered.
pub const TIMEOUT: Duration = Duration::from_secs(90);

/// Remote access is on: the agent's computer may hand lessons to this one.
pub fn remote_on(dir: &Path) -> bool {
    dir.join("remote").join("accept.json").is_file()
}

/// The installed node: an absolute path to an executable file nobody else can rewrite.
pub fn trusted_node(dir: &Path) -> Result<PathBuf, String> {
    let text = std::fs::read_to_string(dir.join("install.json")).map_err(|_| "Explore Anything's install record is missing. Run npx explore-anything setup to put it back.".to_string())?;
    let install: serde_json::Value = serde_json::from_str(&text).map_err(|_| "Explore Anything's install record can't be read. Run npx explore-anything setup to put it back.".to_string())?;
    let node = install.get("node").and_then(|n| n.as_str()).map(PathBuf::from).filter(|p| p.is_absolute());
    let node = node.ok_or("Explore Anything's install record has no node. Run npx explore-anything setup to put it back.")?;
    let real = std::fs::canonicalize(&node).map_err(|_| format!("The node Explore Anything was installed with is gone ({}). Run npx explore-anything setup to put it back.", node.display()))?;
    let meta = std::fs::metadata(&real).map_err(|e| e.to_string())?;
    if !meta.is_file() {
        return Err(format!("{} isn't a program. Run npx explore-anything setup to put it back.", node.display()));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = meta.permissions().mode();
        if mode & 0o111 == 0 || mode & 0o022 != 0 {
            return Err(format!("{} can't be trusted to run (its permissions changed). Run npx explore-anything setup to put it back.", node.display()));
        }
    }
    Ok(real)
}

pub fn server_script(dir: &Path) -> Result<PathBuf, String> {
    let script = dir.join("bin").join("server.mjs");
    if script.is_file() { Ok(script) } else { Err("Explore Anything's server isn't installed here. Run npx explore-anything setup to put it back.".into()) }
}

/// Runs `node server.mjs fetch-draft <id>` and waits, up to `timeout`. Ok when it exits zero.
pub fn fetch_draft(dir: &Path, id: &str, timeout: Duration) -> Result<(), String> {
    if !is_lesson_id(id) {
        return Err("That isn't a lesson id.".into());
    }
    let node = trusted_node(dir)?;
    let script = server_script(dir)?;
    let mut command = Command::new(&node);
    // Its own process group, so a timeout also stops anything it started (ssh).
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut command, 0);
    let mut child = command
        .arg(&script)
        .arg("fetch-draft")
        .arg(id)
        .current_dir(dir)
        .env("EXPLORE_HOME", dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Explore Anything couldn't start its server: {e}"))?;
    // Read stderr as it comes, so a chatty failure can't fill the pipe and stall the child.
    let mut stderr = child.stderr.take();
    let reader = std::thread::spawn(move || {
        let mut text = String::new();
        if let Some(s) = stderr.as_mut() {
            let _ = s.take(64 * 1024).read_to_string(&mut text);
        }
        text
    });
    let started = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if started.elapsed() >= timeout => {
                kill_group(child.id());
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(e) => return Err(e.to_string()),
        }
    };
    let Some(status) = status else {
        // Don't wait on stderr: something it started could still hold it open.
        return Err("Your agent's computer didn't answer in time. Check it's awake and online.".into());
    };
    let said = reader.join().unwrap_or_default();
    if status.success() {
        Ok(())
    } else {
        Err(last_line(&said).unwrap_or_else(|| "Your agent's computer couldn't send the lesson.".into()))
    }
}

#[cfg(unix)]
fn kill_group(pid: u32) {
    let _ = Command::new("/bin/kill").arg("-KILL").arg(format!("-{pid}")).stdout(Stdio::null()).stderr(Stdio::null()).status();
}

#[cfg(not(unix))]
fn kill_group(_pid: u32) {}

/// The last thing the server said, short and printable, for the alert.
pub fn last_line(text: &str) -> Option<String> {
    let line = text.lines().map(str::trim).filter(|l| !l.is_empty()).last()?;
    let clean: String = line.chars().filter(|c| !c.is_control()).take(300).collect();
    (!clean.is_empty()).then_some(clean)
}
