import { randomUUID } from "node:crypto";
import type { Response } from "@explore/protocol";

/**
 * Routes agents' requests to the right browser tab and the answers back: the desktop app's
 * router (app/src-tauri/src/router), with tabs for windows. open_workspace goes by session (a tab
 * per agent session); everything else by lesson.
 */
export interface RouterOptions {
  /** Where this window's page is. */
  address: (window: string) => string;
  /** Opens a tab there, and says so if it couldn't. */
  open: (address: string, failed: () => void) => void;
  saved: () => unknown[];
  exists: (workspace: string) => boolean;
  version: string;
  timeoutMs?: number;
  /** How long a tab may be gone (a reload) before its window counts as closed. */
  graceMs?: number;
}
type Reply = (id: unknown, body: Response) => void;
interface Window {
  send?: ((message: string) => void) | undefined;
  queue: { internal: string; message: string }[];
  /** No tab came up for it, so the next request tries again. */
  unopened?: boolean;
  workspace?: string | undefined;
  leaving?: ReturnType<typeof setTimeout> | undefined;
}

const fail = (code: "invalid" | "not_found" | "unavailable" | "internal", message: string): Response => ({ ok: false, error: { code, message } });

export class Router {
  private readonly windows = new Map<string, Window>();
  private readonly sessions = new Map<string, string>();
  private readonly pending = new Map<string, { window: string; op: string; id: unknown; reply: Reply; timer: ReturnType<typeof setTimeout> }>();
  private readonly opts: RouterOptions;

  constructor(opts: RouterOptions) {
    this.opts = opts;
  }

  /** Handles one message from an agent's server. */
  dispatch(raw: string, reply: Reply): void {
    let envelope: { id?: unknown; body?: { op?: unknown; session?: unknown; workspace?: unknown } };
    try {
      envelope = JSON.parse(raw);
    } catch {
      return reply(null, fail("invalid", "frame is not JSON"));
    }
    const { id = null, body = {} } = envelope ?? {};
    const op = typeof body.op === "string" ? body.op : "";
    if (!op) return reply(id, fail("invalid", "request has no op"));
    if (op === "ping") return reply(id, { ok: true, result: { version: this.opts.version } });
    if (op === "list_lessons") return reply(id, { ok: true, result: { documents: this.opts.saved() } });
    const workspace = typeof body.workspace === "string" ? body.workspace : undefined;
    let window: string;
    if (op === "open_workspace") window = this.forSession(typeof body.session === "string" ? body.session : "default", workspace);
    else {
      const showing = workspace && this.showing(workspace);
      if (!workspace) return reply(id, fail("invalid", "request has no workspace id"));
      if (!showing) return reply(id, this.closedLesson(workspace));
      window = showing;
    }
    this.forward(window, op, id, body, reply);
  }

  /** A window for a saved lesson (from home): the one already showing it, or a new one. */
  windowFor(workspace: string): string {
    return this.showing(workspace) ?? this.track(workspace);
  }

  /** The lesson this window shows, so a reloaded tab comes back to it. */
  workspaceOf(window: string): string | undefined {
    return this.windows.get(window)?.workspace;
  }

  has(window: string): boolean {
    return this.windows.has(window);
  }

  /** The window's page is listening: hand over anything waiting for it. */
  ready(window: string, send: (message: string) => void): void {
    const w = this.windows.get(window);
    if (!w) return;
    clearTimeout(w.leaving);
    w.leaving = undefined;
    w.unopened = false;
    w.send = send;
    for (const { message } of w.queue.splice(0)) send(message);
  }

  /** Only the window a request went to can answer it. */
  respond(window: string, internal: string, body: Response): void {
    if (this.pending.get(internal)?.window === window) this.finish(internal, body);
  }

  bind(window: string, workspace: string): void {
    for (const w of this.windows.values()) if (w.workspace === workspace) w.workspace = undefined;
    const w = this.windows.get(window);
    if (w) w.workspace = workspace;
  }

  /** The page went away: a reload comes straight back, a closed tab doesn't. */
  gone(window: string, send: (message: string) => void): void {
    const w = this.windows.get(window);
    if (!w || w.send !== send) return;
    w.send = undefined;
    w.leaving = setTimeout(() => {
      this.windows.delete(window);
      for (const [session, label] of this.sessions) if (label === window) this.sessions.delete(session);
      for (const [internal, p] of this.pending) if (p.window === window) this.finish(internal, fail("unavailable", "The lesson's browser tab was closed."));
    }, this.opts.graceMs ?? 3000);
    w.leaving.unref?.();
  }

  private showing(workspace: string): string | undefined {
    for (const [label, w] of this.windows) if (w.workspace === workspace) return label;
    return undefined;
  }

  private track(workspace?: string): string {
    const label = `w-${randomUUID().slice(0, 8)}`;
    this.windows.set(label, { queue: [], workspace });
    return label;
  }

  private forSession(session: string, reopen: string | undefined): string {
    const existing = (reopen && this.showing(reopen)) || this.sessions.get(session);
    const label = existing && this.windows.has(existing) ? existing : this.track();
    this.sessions.set(session, label);
    if (label !== existing || this.windows.get(label)!.unopened) this.openTab(label);
    return label;
  }

  private openTab(window: string): void {
    this.windows.get(window)!.unopened = false;
    this.opts.open(this.opts.address(window), () => {
      if (this.windows.get(window)?.send) return;
      for (const [internal, p] of this.pending) if (p.window === window) this.unopened(internal, "No browser could be opened on this computer.");
    });
  }

  /** Gives up on a tab that never came, with the address so the user can open it themselves. */
  private unopened(internal: string, why: string): void {
    const window = this.pending.get(internal)?.window;
    const w = window === undefined ? undefined : this.windows.get(window);
    if (!window || !w) return;
    w.unopened = true;
    // Not left waiting for the tab: the agent asks again once it's open.
    w.queue = w.queue.filter((q) => q.internal !== internal);
    const address = this.opts.address(window);
    this.finish(internal, fail("unavailable", `${why} Give the user this private address to open in a browser on this computer, and call this again once they have: ${address} (If they're connected to it over SSH, they first need port ${new URL(address).port} forwarded: ssh -L ${new URL(address).port}:127.0.0.1:${new URL(address).port} <host>.)`));
  }

  private closedLesson(workspace: string): Response {
    return this.opts.exists(workspace)
      ? fail("not_found", `The lesson "${workspace}" isn't open: the learner closed it or went back to their lessons. If they want to carry on with it, reopen it with open_lesson (workspace: "${workspace}") first.`)
      : fail("not_found", `No lesson "${workspace}". Start one with open_lesson, or find a saved one with find_lessons.`);
  }

  private forward(window: string, op: string, id: unknown, body: unknown, reply: Reply): void {
    const internal = randomUUID();
    const timer = setTimeout(() => {
      if (this.windows.get(window)?.send) this.finish(internal, fail("unavailable", "The lesson's browser tab didn't answer in time. Try again."));
      else this.unopened(internal, "No browser tab opened for the lesson.");
    }, this.opts.timeoutMs ?? 28_000);
    timer.unref?.();
    this.pending.set(internal, { window, op, id, reply, timer });
    const message = JSON.stringify({ id: internal, body });
    const w = this.windows.get(window)!;
    if (w.send) w.send(message);
    else w.queue.push({ internal, message });
  }

  private finish(internal: string, body: Response): void {
    const p = this.pending.get(internal);
    if (!p) return;
    this.pending.delete(internal);
    clearTimeout(p.timer);
    const workspace = p.op === "open_workspace" && body.ok ? (body.result as { workspace?: unknown } | undefined)?.workspace : undefined;
    if (typeof workspace === "string") this.bind(p.window, workspace);
    p.reply(p.id, body);
  }
}
