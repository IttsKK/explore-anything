import { randomUUID } from "node:crypto";
import type { Envelope, Request, Response, RuntimeInfo } from "@explore/protocol";
import WebSocket from "ws";
import { readRuntime } from "./files.ts";
import { launchApp } from "./launch.ts";

/** Sends one request to the Explore Anything app and resolves with its response. */
export interface Bridge {
  send(body: Request): Promise<Response>;
  close(): void;
}

export interface WsBridgeOptions {
  /**
   * An app on another computer (`ws://host:port/?token=…`, from `npx explore-anything setup --connect`).
   * Dialled directly; never launched from here. See remote.ts.
   */
  url?: string;
  /** How long to wait for the app to start after launching it. */
  launchTimeoutMs?: number;
  requestTimeoutMs?: number;
  readRuntime?: () => Promise<RuntimeInfo | undefined>;
  launch?: () => Promise<void>;
}

export const remoteUnavailable = "Couldn't reach Explore Anything. Ask the user to [open Explore Anything](explore-anything://open) on their computer, then retry.";
const unavailable = (message: string): Response => ({ ok: false, error: { code: "unavailable", message } });

/** Connects to the app over a local WebSocket, launching the app if it isn't running. */
export class WsBridge implements Bridge {
  private socket: WebSocket | undefined;
  private connecting: Promise<WebSocket> | undefined;
  private readonly pending = new Map<string, (r: Response) => void>();
  private readonly opts: Required<WsBridgeOptions>;

  constructor(options: WsBridgeOptions = {}) {
    this.opts = {
      launchTimeoutMs: 20_000,
      requestTimeoutMs: 30_000,
      readRuntime,
      launch: launchApp,
      url: "",
      ...options,
    };
  }

  async send(body: Request): Promise<Response> {
    let socket: WebSocket;
    try {
      socket = await this.connect();
    } catch (e) {
      return unavailable((e as Error).message);
    }
    const id = randomUUID();
    return new Promise<Response>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve(unavailable("The Explore Anything app didn't answer in time."));
      }, this.opts.requestTimeoutMs);
      this.pending.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      socket.send(JSON.stringify({ id, body } satisfies Envelope<Request>));
    });
  }

  close(): void {
    this.socket?.close();
  }

  private connect(): Promise<WebSocket> {
    if (this.socket?.readyState === WebSocket.OPEN) return Promise.resolve(this.socket);
    this.connecting ??= this.open().finally(() => (this.connecting = undefined));
    return this.connecting;
  }

  private async open(): Promise<WebSocket> {
    if (this.opts.url) {
      try {
        return await this.dial(this.opts.url);
      } catch {
        throw new Error(remoteUnavailable);
      }
    }
    const existing = await this.opts.readRuntime();
    if (existing) {
      try {
        return await this.dial(local(existing));
      } catch {
        // Stale runtime file: fall through and launch.
      }
    }
    await this.opts.launch();
    const deadline = Date.now() + this.opts.launchTimeoutMs;
    while (Date.now() < deadline) {
      await sleep(250);
      const info = await this.opts.readRuntime();
      if (!info || info.pid === existing?.pid) continue;
      try {
        return await this.dial(local(info));
      } catch {
        // The app may still be binding its port; keep polling.
      }
    }
    throw new Error("Couldn't start the Explore Anything app. Is it installed? Run `npx explore-anything setup`.");
  }

  private dial(url: string): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, { handshakeTimeout: 5_000 });
      ws.once("open", () => {
        this.socket = ws;
        ws.on("message", (data) => this.receive(String(data)));
        ws.on("close", () => this.drop());
        resolve(ws);
      });
      ws.once("error", reject);
    });
  }

  private receive(raw: string): void {
    let envelope: Envelope<Response>;
    try {
      envelope = JSON.parse(raw);
    } catch {
      return;
    }
    const resolve = this.pending.get(envelope.id);
    if (!resolve) return;
    this.pending.delete(envelope.id);
    resolve(envelope.body);
  }

  private drop(): void {
    this.socket = undefined;
    for (const resolve of this.pending.values()) resolve(unavailable("The Explore Anything app closed the connection."));
    this.pending.clear();
  }
}

/** The app on this computer, from its runtime.json. */
const local = (info: RuntimeInfo) => `ws://127.0.0.1:${info.port}/?token=${encodeURIComponent(info.token)}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
