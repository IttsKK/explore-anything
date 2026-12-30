// Headless browsers that outlive their script. A script that's killed (Ctrl-C, an agent's
// command timeout) never reaches its `finally`, so the browser it opened kept running and
// its throwaway profile stayed behind; on macOS each launch also copied the whole app into
// the temp folder (Chrome's code-sign clone). Hundreds piled up in a day. Three guards:
// launch flags that skip the clone, a watcher per browser that outlives the script, and a
// sweep of anything earlier runs left.
import { execFileSync, spawn } from "node:child_process";
import { readdirSync, readlinkSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const PROFILE_PREFIX = "exa-shot-";

/**
 * Flags for every launch: no copy of the app per run, no first-run work, and no component
 * updates or background fetches (each run unpacked updates into the temp folder).
 */
// A hidden browser still plays through the speakers, so it is always muted: scenes can make sound.
export const LAUNCH_FLAGS = ["--mute-audio", "--disable-features=MacAppCodeSignClone", "--disable-component-update", "--disable-background-networking", "--no-first-run", "--no-default-browser-check",
  // CI machines have no graphics card: 3D is drawn in software there.
  ...(process.env.CI ? ["--enable-unsafe-swiftshader"] : [])];

/**
 * Watches this script from a separate process: once the script is gone, however it ended,
 * it stops the browser's whole process group and removes its profile (and the socket
 * folder the profile points to). The browser must be spawned `detached`, so its pid is
 * its group.
 */
export function watch(browserPid, profile) {
  // Windows has no process groups or /bin/sh; there the script's own close() has to do.
  if (process.platform === "win32") return;
  const script = `while kill -0 "$1" 2>/dev/null && kill -0 "$2" 2>/dev/null; do sleep 1; done
kill -TERM -- "-$2" 2>/dev/null; sleep 2; kill -KILL -- "-$2" 2>/dev/null
socket=$(readlink "$3/SingletonSocket"); [ -n "$socket" ] && rm -rf "$(dirname "$socket")"; rm -rf "$3"`;
  spawn("/bin/sh", ["-c", script, "reaper", String(process.pid), String(browserPid), profile], { stdio: "ignore", detached: true }).unref();
}

/** Removes a profile and the socket folder it points to (the browser leaves that in the temp folder). */
export function removeProfile(profile) {
  try {
    rmSync(dirname(readlinkSync(join(profile, "SingletonSocket"))), { recursive: true, force: true });
  } catch {
    // No socket: the browser never got that far.
  }
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // The browser is still writing as it closes: its watcher, or the next run's sweep, removes the rest.
  }
}

/** Stops a browser's process group now (for `close()` and when the script exits). */
export function stop(browserPid, signal = "SIGTERM") {
  for (const pid of [-browserPid, browserPid]) {
    try {
      return void process.kill(pid, signal);
    } catch {
      // Not a group (a browser from before groups were used), or already gone.
    }
  }
}

let swept = false;

/** Once per script: stops browsers earlier runs orphaned and removes profiles no browser is using. */
export function sweep() {
  if (swept) return;
  swept = true;
  let ps = "";
  try {
    ps = execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" });
  } catch {
    return;
  }
  const inUse = new Set();
  for (const line of ps.split("\n")) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/);
    const profile = m?.[3].match(new RegExp(`--user-data-dir=(\\S*${PROFILE_PREFIX}\\w+)`))?.[1];
    if (!m || !profile) continue;
    // A browser whose script is gone has been handed to launchd (ppid 1).
    if (m[2] === "1") stop(Number(m[1]), "SIGKILL");
    else inUse.add(profile);
  }
  const dir = tmpdir();
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (!name.startsWith(PROFILE_PREFIX) || inUse.has(path)) continue;
    // Leave a profile a browser is still starting in. Another script may remove it as we look.
    const made = statSync(path, { throwIfNoEntry: false })?.mtimeMs;
    if (made === undefined || Date.now() - made < 60_000) continue;
    removeProfile(path);
  }
}
