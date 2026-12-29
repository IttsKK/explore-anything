// Dev hub: stands in for the desktop app so the workspace can run in a browser tab
// while a real agent drives it through the real MCP server. Dev and testing only.
//
//   node server/scripts/hub.mjs            → prints the page URL to open
//   EXPLORE_HOME defaults to ~/.exa-dev so it never touches a real install.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { WebSocketServer } from "ws";

const home = process.env.EXPLORE_HOME ?? join(homedir(), ".exa-dev");
const token = randomUUID().replaceAll("-", "");
const wss = new WebSocketServer({ host: "127.0.0.1", port: 0 });
const runtimeFile = join(home, "runtime.json");

let page; // the browser tab serving requests
const waiting = []; // frames queued until a page connects
const pending = new Map(); // internal id → { client, id }

wss.on("connection", (socket, req) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.searchParams.get("token") !== token) return socket.close(4001, "bad token");
  if (url.pathname === "/page") return attachPage(socket);
  socket.on("message", (raw) => fromClient(socket, String(raw)));
});

function attachPage(socket) {
  page = socket;
  console.log("page connected");
  socket.on("message", (raw) => {
    const message = JSON.parse(String(raw));
    if (message.type === "save") return save(message.doc);
    const { id, body } = message;
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    p.client.send(JSON.stringify({ id: p.id, body }));
  });
  socket.on("close", () => {
    console.log("page closed");
    if (page === socket) page = undefined;
  });
  // A reloaded page picks up where it left off, like the app reopening a saved workspace.
  const last = lastDoc();
  if (last) socket.send(JSON.stringify({ type: "restore", doc: last }));
  while (waiting.length) socket.send(waiting.shift());
}

function lastDoc() {
  try {
    const id = readFileSync(join(home, "last-workspace"), "utf8").trim();
    const file = join(home, "workspaces", `${id}.json`);
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
  } catch {
    return undefined;
  }
}

function savedDocs() {
  const dir = join(home, "workspaces");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => {
      try {
        return [JSON.parse(readFileSync(join(dir, f), "utf8"))];
      } catch {
        return [];
      }
    });
}

function save(doc) {
  const dir = join(home, "workspaces");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${doc.workspace.id}.json`), JSON.stringify(doc));
}

function fromClient(client, raw) {
  const { id, body } = JSON.parse(raw);
  if (body?.op === "ping") return client.send(JSON.stringify({ id, body: { ok: true, result: { version: "dev-hub" } } }));
  // Answered here, like the app answers it: every saved lesson, read from disk.
  if (body?.op === "list_lessons") return client.send(JSON.stringify({ id, body: { ok: true, result: { documents: savedDocs() } } }));
  const internal = randomUUID();
  pending.set(internal, { client, id });
  const frame = JSON.stringify({ id: internal, body });
  if (page) page.send(frame);
  else waiting.push(frame);
  console.log(`→ ${body?.op}`);
}

wss.on("listening", () => {
  const { port } = wss.address();
  mkdirSync(home, { recursive: true });
  writeFileSync(runtimeFile, JSON.stringify({ port, token, pid: process.pid, version: "dev-hub" }));
  const hub = encodeURIComponent(`ws://127.0.0.1:${port}/page?token=${token}`);
  console.log(`Explore Anything dev hub on ${port} (EXPLORE_HOME=${home})`);
  console.log(`open: http://localhost:1420/?view=workspace&hub=${hub}`);
});

const stop = () => {
  rmSync(runtimeFile, { force: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
