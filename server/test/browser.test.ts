import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import WebSocket from "ws";
import { opener } from "../src/browser/open.ts";
import { startHost } from "../src/browser/host.ts";
import { WsBridge } from "../src/bridge.ts";

let home: string;
let host: Awaited<ReturnType<typeof startHost>>;
let opened: string[];
let idled = false;
const old = process.env.EXPLORE_HOME;
const sockets: WebSocket[] = [];

const start = (more = {}) => startHost({ ui: join(home, "ui"), version: "test", open: (url) => opened.push(url), graceMs: 60, onidle: () => (idled = true), ...more });
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "exa-host-"));
  process.env.EXPLORE_HOME = home;
  opened = [];
  idled = false;
  mkdirSync(join(home, "ui"));
  writeFileSync(join(home, "ui", "index.html"), "<!doctype html><html><head></head><body>window</body></html>");
  writeFileSync(join(home, "ui", "app.js"), "1");
  writeFileSync(join(home, "secret.json"), "{}");
  host = await start();
});
afterEach(async () => {
  sockets.splice(0).forEach((s) => s.terminate());
  await host.close();
  if (old === undefined) delete process.env.EXPLORE_HOME;
  else process.env.EXPLORE_HOME = old;
  rmSync(home, { recursive: true, force: true });
});

const cookie = () => `exa_${host.port}=${host.key}`;
/** fetch() won't send a Host or Origin of our choosing; an attacker's client would. */
const get = (path: string, headers: Record<string, string> = {}, method = "GET", body?: string) =>
  new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: host.port, path, method, headers }, (res) => {
      let text = "";
      res.on("data", (c) => (text += c));
      res.on("end", () => resolve({ status: res.statusCode!, body: text, headers: res.headers }));
    });
    req.on("error", reject);
    req.end(body);
  });
const api = (name: string, body: unknown) => get(`/api/${name}`, { cookie: cookie(), origin: host.origin }, "POST", JSON.stringify(body)).then((r) => ({ ...r, json: r.status === 200 ? JSON.parse(r.body) : undefined }));
const doc = (id: string) => ({ format: "exa.workspace", version: 2, kits: {}, workspace: { id, title: "T" } });

/** Stands in for a browser tab: answers what it's asked, as the window would. */
async function tab(url: string, answer: (body: { op: string }) => unknown) {
  const window = new URL(url).pathname.split("/").pop();
  const ws = new WebSocket(`ws://127.0.0.1:${host.port}/page?window=${window}`, { headers: { cookie: cookie(), origin: host.origin } });
  sockets.push(ws);
  await new Promise((r, reject) => (ws.once("open", r), ws.once("error", reject)));
  ws.on("message", (raw) => {
    const { id, body } = JSON.parse(String(raw));
    ws.send(JSON.stringify({ type: "respond", id, body: { ok: true, result: answer(body) } }));
  });
  ws.send(JSON.stringify({ type: "ready" }));
  return ws;
}
const agent = () => new WsBridge({ launch: async () => { throw new Error("already running"); } });
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); };

it("opens one tab per agent session and carries requests to it and back", async () => {
  const a = agent();
  const opening = a.send({ op: "open_workspace", title: "T", plan: ["One"], session: "s1" });
  await until(() => opened.length > 0);
  expect(opened).toHaveLength(1);
  await tab(opened[0]!, (body) => (body.op === "open_workspace" ? { workspace: "ws-1" } : { did: body.op }));
  expect(await opening).toEqual({ ok: true, result: { workspace: "ws-1" } });
  expect(await a.send({ op: "read_activity", workspace: "ws-1" })).toEqual({ ok: true, result: { did: "read_activity" } });
  // The same session's next lesson goes in the same tab; another agent gets its own.
  await a.send({ op: "open_workspace", title: "U", plan: ["One"], session: "s1" });
  expect(opened).toHaveLength(1);
  void a.send({ op: "open_workspace", title: "V", plan: ["One"], session: "s2" });
  await until(() => opened.length > 1);
  expect(opened).toHaveLength(2);
  a.close();
});

it("hands over the address when no browser opens, and picks up once someone opens it", async () => {
  await host.close();
  host = await start({ open: (url: string, failed: () => void) => (opened.push(url), setTimeout(failed, 5)) });
  const a = agent();
  const open = () => a.send({ op: "open_workspace", title: "T", plan: ["One"], session: "s1" });
  const first = JSON.stringify(await open());
  expect(first).toContain(opened[0]!);
  expect(first).toContain(`ssh -L ${host.port}:127.0.0.1:${host.port}`);
  // The user opens it themselves: the lesson goes there, once.
  const asked: string[] = [];
  await tab(opened[0]!, (body) => (asked.push(body.op), { workspace: "ws-1" }));
  expect(await open()).toEqual({ ok: true, result: { workspace: "ws-1" } });
  expect(asked).toEqual(["open_workspace"]);
  a.close();
});

it("gives the address too when the tab never answers", async () => {
  await host.close();
  host = await start({ timeoutMs: 40 });
  const a = agent();
  expect(JSON.stringify(await a.send({ op: "open_workspace", title: "T", plan: ["One"], session: "s1" }))).toContain(opened[0]!);
  a.close();
});

it("tells the agent when the tab is closed, but waits out a reload", async () => {
  const a = agent();
  const opening = a.send({ op: "open_workspace", title: "T", plan: ["One"], session: "s1" });
  await until(() => opened.length > 0);
  const first = await tab(opened[0]!, () => ({ workspace: "ws-1" }));
  await opening;
  first.close();
  await new Promise((r) => setTimeout(r, 15));
  // Back within the grace period: still the same lesson.
  const second = await tab(opened[0]!, () => ({ again: true }));
  expect(await a.send({ op: "read_activity", workspace: "ws-1" })).toEqual({ ok: true, result: { again: true } });
  writeFileSync(join(home, "ws.txt"), "");
  await api("saveWorkspace", { document: doc("ws-1") });
  second.close();
  await new Promise((r) => setTimeout(r, 120));
  const gone = await a.send({ op: "read_activity", workspace: "ws-1" });
  expect(JSON.stringify(gone)).toContain("isn't open");
  expect(JSON.stringify(await a.send({ op: "read_activity", workspace: "nope" }))).toContain("No lesson");
  a.close();
});

it("keeps lessons, pictures and settings where the desktop app does", async () => {
  await api("saveWorkspace", { document: doc("ws-1") });
  expect(JSON.parse(readFileSync(join(home, "workspaces", "ws-1.json"), "utf8"))).toEqual(doc("ws-1"));
  expect((await api("listWorkspaces", {})).json).toEqual([doc("ws-1")]);
  const image = Buffer.from("RIFF\x10\0\0\0WEBPVP8 tiny", "latin1").toString("base64");
  await api("saveThumbnail", { id: "ws-1", theme: "light", image });
  expect(existsSync(join(home, "workspaces", "ws-1.thumb.light.webp"))).toBe(true);
  expect((await api("loadThumbnail", { id: "ws-1", theme: "light" })).json).toBe(image);
  expect((await api("listThumbnails", {})).json).toMatchObject([{ id: "ws-1", theme: "light" }]);
  await api("saveSettings", { settings: { theme: "dark" } });
  expect((await api("loadSettings", {})).json).toEqual({ theme: "dark" });
  await api("deleteWorkspace", { id: "ws-1" });
  expect((await api("loadWorkspace", { id: "ws-1" })).json).toBeNull();
  expect((await api("listThumbnails", {})).json).toEqual([]);
  for (const id of ["../secret", "a/b", "", null]) expect((await api("loadWorkspace", { id })).status).toBe(400);
  expect((await api("saveThumbnail", { id: "ws-1", theme: "light", image: Buffer.from("<svg>").toString("base64") })).status).toBe(400);
});

it("keeps a recording the learner saved, piece by piece, and nowhere else", async () => {
  const piece = (text: string) => Buffer.from(text).toString("base64");
  const path = (await api("keepRecording", { name: "cube-1", first: true, piece: piece("one ") })).json as string;
  expect(path).toBe(join(home, "recordings", "cube-1.rec"));
  await api("keepRecording", { name: "cube-1", first: false, piece: piece("two") });
  expect(readFileSync(path, "utf8")).toBe("one two");
  await api("keepRecording", { name: "cube-1", first: true, piece: piece("again") });
  expect(readFileSync(path, "utf8")).toBe("again");
  expect((await api("keepRecording", { name: "../cube", first: true, piece: piece("x") })).status).toBe(400);
  expect((await api("keepRecording", { name: "never-started", first: false, piece: piece("x") })).status).toBe(400);
});

it("shows nothing to other websites, other programs or other host names", async () => {
  // No key, a wrong key, a wrong cookie.
  expect((await get("/home")).status).toBe(403);
  expect((await get("/home?key=nope")).status).toBe(403);
  expect((await get("/home", { cookie: `exa_${host.port}=nope` })).status).toBe(403);
  // The key becomes a cookie, and leaves the address.
  const first = await get(`/home?key=${host.key}`);
  expect(String(first.headers["set-cookie"])).toMatch(/HttpOnly; SameSite=Strict/);
  expect(first.body).toContain('location.replace("/home")');
  expect((await get("/home", { cookie: cookie() })).body).toContain("__EXA_LAUNCH__");
  // DNS rebinding: right address, someone else's name.
  expect((await get("/home", { cookie: cookie(), host: `evil.example:${host.port}` })).status).toBe(403);
  // Another site's page, even with the cookie.
  expect((await get("/api/listWorkspaces", { cookie: cookie(), origin: "https://evil.example" }, "POST", "{}")).status).toBe(403);
  expect((await get("/api/constructor", { cookie: cookie(), origin: host.origin }, "POST", "{}")).status).toBe(404);
  // Nothing outside the window's own files.
  expect((await get("/app.js", { cookie: cookie() })).status).toBe(200);
  for (const path of ["/../secret.json", "/%2e%2e/secret.json", "/..%2fsecret.json"]) expect((await get(path, { cookie: cookie() })).status).toBe(404);
  // A web page can't pose as an agent, nor an agent without the token.
  const refused = (path: string, headers: Record<string, string>) => new Promise((r) => { const ws = new WebSocket(`ws://127.0.0.1:${host.port}${path}`, { headers }); ws.once("open", () => r(false)); ws.once("error", () => r(true)); });
  expect(await refused(`/?token=${host.token}`, { origin: "https://evil.example" })).toBe(true);
  expect(await refused("/?token=x", {})).toBe(true);
  expect(await refused("/page?window=w-1", { origin: host.origin, cookie: cookie() })).toBe(true);
  if (process.platform !== "win32") expect(statSync(join(home, "runtime.json")).mode & 0o077).toBe(0);
});

it("stops by itself when nobody is using it, and leaves nothing behind", async () => {
  await host.close();
  host = await start({ idleMs: 30 });
  await until(() => idled);
  expect(idled).toBe(true);
  expect(existsSync(join(home, "runtime.json"))).toBe(false);
});

it("opens a browser on every system", () => {
  const url = "http://127.0.0.1:1/w/a?key=b&c=d";
  expect(opener("darwin", url)).toEqual(["open", [url]]);
  expect(opener("linux", url)).toEqual(["xdg-open", [url]]);
  expect(opener("win32", url)[0]).toBe("rundll32");
  // WSL has no browser of its own: Windows opens it.
  expect(opener("linux", url, undefined, true)).toEqual(["rundll32.exe", ["url.dll,FileProtocolHandler", url]]);
});

it("a browser that can't even be started is reported, not thrown", async () => {
  const { openBrowser } = await import("../src/browser/open.ts");
  const before = process.env.EXPLORE_BROWSER_CMD;
  process.env.EXPLORE_BROWSER_CMD = "nothing-here";
  // A null byte makes spawn itself throw, as Windows does for some programs.
  await new Promise<void>((failed) => openBrowser("http://127.0.0.1:1/\u0000", failed));
  if (before === undefined) delete process.env.EXPLORE_BROWSER_CMD;
  else process.env.EXPLORE_BROWSER_CMD = before;
});
