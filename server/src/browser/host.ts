import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize, sep } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { paths } from "../paths.ts";
import { Router } from "./router.ts";
import { keepRecording, safeId, store, thumbs, writeAtomic } from "./store.ts";

/**
 * Explore Anything without the desktop app: lessons open in the learner's own browser, on any system. It
 * speaks the app's protocol to agents (runtime.json, a token, one WebSocket), so nothing else
 * knows the difference, and it stops by itself once nobody is using it.
 *
 * It listens on this computer only. Agents need the token in runtime.json. Pages need a key that
 * only the address we open holds; it's swapped for a cookie at once, so it doesn't stay in the
 * address bar or history. Requests from any other site, or by any other host name, are refused.
 */
export interface HostOptions {
  /** The built window (app/dist). */
  ui: string;
  version: string;
  open: (url: string, failed: () => void) => void;
  /** How long to stay with nothing connected. */
  idleMs?: number;
  onidle?: () => void;
  graceMs?: number;
  timeoutMs?: number;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".wasm": "application/wasm",
};
const MAX_BODY = 8_000_000;
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function startHost(opts: HostOptions) {
  const token = randomBytes(24).toString("hex");
  const key = randomBytes(24).toString("hex");
  let port = 0;
  const origin = () => `http://127.0.0.1:${port}`;
  const cookie = () => `exa_${port}`;
  const router = new Router({ version: opts.version, saved: store.list, exists: store.exists, address: (w) => `${origin()}/w/${w}?key=${key}`, open: opts.open, ...(opts.graceMs === undefined ? {} : { graceMs: opts.graceMs }), ...(opts.timeoutMs === undefined ? {} : { timeoutMs: opts.timeoutMs }) });

  const ours = (req: IncomingMessage) => req.headers.host === `127.0.0.1:${port}`;
  const known = (req: IncomingMessage) => {
    const found = (req.headers.cookie ?? "").split(/;\s*/).find((c) => c.startsWith(`${cookie()}=`));
    return !!found && same(found.slice(cookie().length + 1), key);
  };

  const api: Record<string, (body: Record<string, unknown>) => unknown> = {
    loadWorkspace: (b) => store.load(b.id) ?? null,
    saveWorkspace: (b) => store.save(b.document),
    listWorkspaces: () => store.list(),
    deleteWorkspace: (b) => store.remove(b.id),
    saveThumbnail: (b) => thumbs.save(b.id, b.theme, Buffer.from(String(b.image), "base64")),
    loadThumbnail: (b) => {
      const image = thumbs.load(b.id, b.theme);
      return image ? Buffer.from(image).toString("base64") : null;
    },
    listThumbnails: () => thumbs.list(),
    keepRecording: (b) => keepRecording(b.name, Buffer.from(String(b.piece), "base64"), b.first === true),
    loadSettings: () => store.settings(),
    saveSettings: (b) => store.saveSettings(b.settings),
  };

  const end = (res: ServerResponse, status: number, type = "text/plain; charset=utf-8", body: string | Buffer = "") => res.writeHead(status, { "content-type": type, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store" }).end(body);

  /** The window's page, told what to show the way the desktop app tells it. */
  const page = (res: ServerResponse, launch: Record<string, unknown>) => {
    const html = readFileSync(join(opts.ui, "index.html"), "utf8");
    const told = `<script>window.__EXA_LAUNCH__=${JSON.stringify(launch).replaceAll("<", "\\u003c")}</script>`;
    res.setHeader("content-security-policy", "frame-ancestors 'none'");
    end(res, 200, TYPES[".html"], html.replace("<head>", `<head><base href="/">${told}`));
  };

  const server = createServer((req, res) => {
    void handle(req, res).catch((e: Error) => (res.headersSent ? res.end() : end(res, 400, undefined, e.message)));
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<unknown> {
    if (!ours(req)) return end(res, 403);
    const url = new URL(req.url ?? "/", origin());
    const given = url.searchParams.get("key");
    if (req.method === "GET" && given !== null) {
      if (!same(given, key)) return end(res, 403);
      url.searchParams.delete("key");
      res.setHeader("set-cookie", `${cookie()}=${key}; HttpOnly; SameSite=Strict; Path=/`);
      // Not a redirect: a Strict cookie set on the way in from another program wouldn't be sent along with one.
      return end(res, 200, TYPES[".html"], `<!doctype html><title>Explore Anything</title><script>location.replace(${JSON.stringify(url.pathname + url.search)})</script>`);
    }
    if (!known(req)) return end(res, 403, undefined, "This lesson was opened from somewhere else. Ask your AI to open it again.");
    if (url.pathname.startsWith("/api/")) {
      if (req.method !== "POST" || req.headers.origin !== origin()) return end(res, 403);
      const call = Object.hasOwn(api, url.pathname.slice(5)) ? api[url.pathname.slice(5)] : undefined;
      if (!call) return end(res, 404);
      return end(res, 200, TYPES[".json"], JSON.stringify(call(await bodyOf(req)) ?? null));
    }
    if (req.method !== "GET") return end(res, 405);
    if (url.pathname === "/" || url.pathname === "/home") return page(res, { view: "home", web: "home" });
    if (url.pathname === "/open") {
      return void res.writeHead(302, { location: `/w/${router.windowFor(safeId(url.searchParams.get("workspace")))}` }).end();
    }
    const window = /^\/w\/([a-z0-9-]+)$/.exec(url.pathname)?.[1];
    if (window) {
      // A tab from before this Explore Anything started, or left for a while: home has its lesson.
      if (!router.has(window)) return void res.writeHead(302, { location: "/home" }).end();
      const workspace = router.workspaceOf(window);
      return page(res, { view: "workspace", web: window, ...(workspace ? { workspace } : {}) });
    }
    const file = normalize(join(opts.ui, decodeURIComponent(url.pathname)));
    if (!file.startsWith(normalize(opts.ui) + sep) || !existsSync(file) || !TYPES[extname(file)]) return end(res, 404);
    res.writeHead(200, { "content-type": TYPES[extname(file)]!, "x-content-type-options": "nosniff", "cache-control": "max-age=31536000, immutable" }).end(readFileSync(file));
  }

  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY });
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const refuse = () => socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    if (!ours(req)) return refuse();
    if (url.pathname === "/page") {
      const window = url.searchParams.get("window") ?? "";
      if (req.headers.origin !== origin() || !known(req) || !router.has(window)) return refuse();
      return sockets.handleUpgrade(req, socket, head, (ws) => attachPage(ws, window));
    }
    // An agent's server. Browsers always say where they come from, so a web page can't pose as one.
    if (req.headers.origin !== undefined || !same(url.searchParams.get("token") ?? "", token)) return refuse();
    sockets.handleUpgrade(req, socket, head, (ws) => {
      ws.on("message", (raw) => router.dispatch(String(raw), (id, body) => ws.send(JSON.stringify({ id, body }))));
      watch(ws);
    });
  });

  function attachPage(ws: WebSocket, window: string) {
    const send = (message: string) => ws.send(message);
    ws.on("message", (raw) => {
      const message = JSON.parse(String(raw)) as { type: string; workspace?: string; id?: string; body?: never };
      if (message.type === "ready") router.ready(window, send);
      if (message.type === "bind" && message.workspace) router.bind(window, message.workspace);
      if (message.type === "respond" && message.id) router.respond(window, message.id, message.body!);
    });
    ws.on("close", () => router.gone(window, send));
    watch(ws);
  }

  let idle: ReturnType<typeof setTimeout> | undefined;
  const rest = () => {
    clearTimeout(idle);
    if (!sockets.clients.size) idle = setTimeout(() => void close().then(opts.onidle), opts.idleMs ?? 10 * 60_000);
  };
  function watch(ws: WebSocket) {
    clearTimeout(idle);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => setImmediate(rest));
  }

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  port = (server.address() as AddressInfo).port;
  // Readable by this user only: it holds the token.
  writeAtomic(paths.runtime(), JSON.stringify({ port, token, pid: process.pid, version: opts.version }), 0o600);
  rest();

  async function close(): Promise<void> {
    clearTimeout(idle);
    try {
      if ((JSON.parse(readFileSync(paths.runtime(), "utf8")) as { token?: string }).token === token) rmSync(paths.runtime(), { force: true });
    } catch {
      // Already gone.
    }
    for (const ws of sockets.clients) ws.terminate();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
  return { port, token, key, origin: origin(), close };
}

async function bodyOf(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Error("too much at once");
    chunks.push(chunk as Buffer);
  }
  return chunks.length ? (JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>) : {};
}
