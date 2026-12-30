// A headless Chromium page over the DevTools protocol, for scripts that screenshot or
// drive the dev server. No dependencies (Node 22 has WebSocket). The browser's profile
// is a throwaway folder, removed by close(), or by its watcher if the script is killed
// (see reaper.mjs).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LAUNCH_FLAGS, PROFILE_PREFIX, removeProfile, stop, sweep, watch } from "./reaper.mjs";

const BROWSERS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
];

/** How long the page may take to answer one command before it counts as hung. */
const HUNG_MS = 45_000;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Stops a script early, and clearly, when no dev server answers on `port`. */
export async function needServer(port) {
  const up = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
  if (up) return;
  console.error(`Nothing answers on port ${port}. Start the dev server first (and keep it running for the whole check):
  pnpm --filter @explore/app exec vite --port ${port} --strictPort --bypass-lock`);
  process.exit(2);
}

// A Mac that sleeps mid-run stops the page's animation frames, and every wait turns
// into a hang. Keep it awake for as long as this script runs.
if (process.platform === "darwin") spawn("caffeinate", ["-dimsu", "-w", String(process.pid)], { stdio: "ignore", detached: true }).unref();

/**
 * Opens `url` at `width`×`height` and waits for the workspace to draw (or for `waitFor`, a CSS
 * selector, on pages that aren't a lesson window, like a kit's concept page).
 * Returns { evaluate(js), screenshot(clip?) → PNG Buffer, film(), mouse(type, x, y), resize(w, h), errors(), close() }.
 */
export async function openPage(url, { width = 768, height = 608, dark = false, scale = 2, reduced = false, waitFor = ".workspace", flags = [], before = "", touch = false } = {}) {
  const binary = BROWSERS.find(existsSync);
  if (!binary) throw new Error("No Chromium-based browser found.");
  // A throwaway profile per run (a few hundred MB once Chrome fills it), removed on close.
  sweep();
  const profile = mkdtempSync(join(tmpdir(), PROFILE_PREFIX));
  // Its own process group, so the browser and its helpers stop together, whoever stops them.
  const browser = spawn(binary, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", ...(scale ? [`--force-device-scale-factor=${scale}`] : []), ...LAUNCH_FLAGS, ...flags, "about:blank"], { stdio: "ignore", detached: true });
  watch(browser.pid, profile);
  const onExit = () => stop(browser.pid);
  process.once("exit", onExit);
  let socket;
  const close = async () => {
    socket?.close();
    process.off("exit", onExit);
    const exited = new Promise((r) => browser.once("exit", r));
    stop(browser.pid);
    // Chrome writes to its profile until it exits; wait (briefly) before removing it.
    await Promise.race([exited, sleep(3000)]);
    removeProfile(profile);
  };
  try {
    let version;
    for (let i = 0; i < 200 && !version; i++) {
      await sleep(100);
      // The browser picks a free port and writes it in its profile, so browsers side by side never share one.
      const port = existsSync(join(profile, "DevToolsActivePort")) && readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
      if (port) version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => undefined);
    }
    if (!version) throw new Error("Browser didn't start.");
    socket = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((r) => socket.addEventListener("open", r, { once: true }));
    let next = 0;
    const waiting = new Map();
    // Errors the page logs from the moment it loads, including while it first draws.
    const logged = [];
    // Live scenes run in sandboxed frames, each a target of its own.
    const frames = [];
    let onPaused;
    let onFrame;
    socket.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && waiting.has(msg.id)) waiting.get(msg.id)(msg);
      if (msg.method === "Target.attachedToTarget" && msg.params.targetInfo.type === "iframe") {
        frames.push(msg.params.sessionId);
        // Its console too: what goes wrong inside a scene is said there.
        send("Runtime.enable", {}, msg.params.sessionId).catch(() => {});
      }
      if (msg.method === "Target.detachedFromTarget") { const i = frames.indexOf(msg.params.sessionId); if (i >= 0) frames.splice(i, 1); }
      if (msg.method === "Page.screencastFrame") onFrame?.(msg.params);
      if (msg.method === "Debugger.paused") onPaused?.(msg.params);
      if (msg.method === "Runtime.exceptionThrown") logged.push(String(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text).split("\n")[0]);
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") logged.push(msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").split("\n")[0]);
    });
    // A page stuck in an endless loop never answers: fail with a clear message instead of stalling.
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++next;
        const timer = setTimeout(() => {
          waiting.delete(id);
          reject(new Error(`the page stopped answering for ${HUNG_MS / 1000}s (${method}${params.expression ? ` ${String(params.expression).slice(0, 60)}` : ""}): an endless loop or runaway work in a view, or in what it publishes`));
        }, HUNG_MS);
        waiting.set(id, (msg) => {
          clearTimeout(timer);
          waiting.delete(id);
          msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
        });
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    // The browser's own scale (the launch flag), not an emulated one: that never reaches sandboxed frames, so live scenes would draw at half size.
    const resize = (w, h) => s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 0, mobile: touch });
    await resize(width, height);
    if (touch) await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await s("Runtime.enable");
    await s("Debugger.enable");
    await s("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
    await s("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, ...(reduced ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [])],
    });
    // Runs in the page ahead of its own scripts: to stand in for something it would fetch.
    if (before) {
      await s("Page.enable");
      await s("Page.addScriptToEvaluateOnNewDocument", { source: before });
    }
    await s("Page.navigate", { url });
    /** On a hang, pauses the page to say where it's stuck: a busy loop has a stack; an idle page is awaiting something that never comes. */
    const whereStuck = async () => {
      const paused = new Promise((r) => (onPaused = r));
      s("Debugger.pause").catch(() => {});
      const at = await Promise.race([paused, sleep(3000).then(() => undefined)]);
      onPaused = undefined;
      if (!at) {
        const doing = await s("Runtime.evaluate", { expression: "window.__lp?.doing ?? ''", returnByValue: true }).then((o) => o.result?.value).catch(() => "");
        const frames = await s("Runtime.evaluate", { expression: "new Promise((r) => { requestAnimationFrame(() => r(true)); setTimeout(() => r(false), 1000); })", awaitPromise: true, returnByValue: true }).then((o) => o.result?.value).catch(() => undefined);
        const why = frames === false ? "the page gets no animation frames (did the machine sleep?)" : "it's awaiting something that never happens (a promise, an action)";
        return `the page is idle: ${why}${doing ? `, while ${doing}` : ""}`;
      }
      s("Debugger.resume").catch(() => {});
      const frames = at.callFrames.slice(0, 8).map((f) => `${f.functionName || "(anonymous)"} ${f.url.replace(/^.*?\/(kits|workspace|engine|app)\//, "$1/").replace(/\?.*$/, "")}:${f.location.lineNumber + 1}`);
      return `busy in:\n      ${frames.join("\n      ")}`;
    };
    /** A page command that, if the page hangs, says where it's stuck. */
    const ask = (method, params) =>
      s(method, params).catch(async (e) => {
        if (/stopped answering/.test(e.message)) e.message += `; ${await whereStuck()}`;
        throw e;
      });
    const evaluate = async (expression) => {
      const out = await ask("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text);
      return out.result?.value;
    };
    for (let i = 0; i < 100; i++) {
      if (await evaluate(`!!document.querySelector(${JSON.stringify(waitFor)})`)) break;
      await sleep(100);
    }
    /** The page as a PNG; `clip` ({x, y, width, height} in CSS px) for one region. */
    const screenshot = async (clip) => Buffer.from((await ask("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) })).data, "base64");
    /** A real mouse event, as a person's pointer would make it: type is "mousePressed", "mouseMoved" or "mouseReleased". */
    const mouse = (type, x, y) => ask("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: type === "mouseMoved" ? 0 : 1, pointerType: "mouse" });
    /**
     * Errors logged since the last call (console.error and uncaught exceptions).
     * A kit that fails to load is left out: kits load independently, so it's usually
     * another builder's kit mid-edit, and a broken kit under test shows up anyway as
     * "Unknown component kind".
     */
    const errors = () => logged.splice(0).filter((e) => !e.includes("[exa] kit failed to load")).map((e) => e.slice(0, 300));
    /** Runs an expression inside the live scene on screen (not one being checked out of sight). */
    const frame = async (expression) => {
      for (const id of [...frames].reverse()) {
        const ask = (e) => send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }, id);
        const shown = await ask("!!window.__EXA__ && !window.__EXA__.check").catch(() => undefined);
        if (!shown?.result?.value) continue;
        const out = await ask(expression);
        if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text);
        return out.result?.value;
      }
      throw new Error("no live scene on screen");
    };
    /** Where something in the live scene is, in the page's own pixels: the middle of the first match, or of the button with these words. */
    const spot = async (what) => {
      const at = await frame(`(() => { const e = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(what)} && b.offsetParent) ?? (() => { try { return document.querySelector(${JSON.stringify(what)}); } catch { return null; } })(); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (!at) throw new Error(`nothing in the scene matches ${what}`);
      const box = await evaluate(`(() => { const r = document.querySelector(".scene iframe").getBoundingClientRect(); return { x: r.x, y: r.y }; })()`);
      return { x: at.x + box.x, y: at.y + box.y };
    };
    /** Films the page as it's drawn. Returns stop() → [{ jpeg, at (seconds) }]. */
    const film = async () => {
      const frames = [];
      onFrame = ({ data, metadata, sessionId: frame }) => {
        frames.push({ jpeg: Buffer.from(data, "base64"), at: metadata.timestamp });
        s("Page.screencastFrameAck", { sessionId: frame }).catch(() => {});
      };
      await s("Page.startScreencast", { format: "jpeg", quality: 92 });
      return async () => {
        await s("Page.stopScreencast");
        onFrame = undefined;
        return frames;
      };
    };
    return { film, evaluate, frame, spot, screenshot, mouse, resize, close, errors };
  } catch (e) {
    await close();
    throw e;
  }
}
