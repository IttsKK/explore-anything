import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer } from "ws";
import { WsBridge } from "../src/bridge.ts";

const servers: WebSocketServer[] = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

function fakeApp(token: string) {
  const wss = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  servers.push(wss);
  wss.on("connection", (ws, req) => {
    if (!req.url?.includes(`token=${token}`)) return ws.close();
    ws.on("message", (raw) => {
      const { id, body } = JSON.parse(String(raw));
      ws.send(JSON.stringify({ id, body: { ok: true, result: { echo: body.op } } }));
    });
  });
  return new Promise<number>((r) => wss.on("listening", () => r((wss.address() as AddressInfo).port)));
}

describe("WsBridge", () => {
  it("talks to an app on another computer by its address, and never launches one", async () => {
    const token = randomUUID();
    const port = await fakeApp(token);
    let launched = false;
    const bridge = new WsBridge({ url: `ws://127.0.0.1:${port}/?token=${token}`, readRuntime: async () => undefined, launch: async () => void (launched = true) });
    expect(await bridge.send({ op: "ping" })).toEqual({ ok: true, result: { echo: "ping" } });
    expect(launched).toBe(false);
    bridge.close();
  });

  it("asks for the app to be opened without exposing addresses or setup commands", async () => {
    const bridge = new WsBridge({ url: "ws://127.0.0.1:1/?token=x", launch: async () => { throw new Error("should not launch"); } });
    const res = await bridge.send({ op: "ping" });
    expect(res.ok).toBe(false);
    expect(JSON.stringify(res)).toContain("[open Explore Anything](explore-anything://open) on their computer");
    expect(JSON.stringify(res)).not.toMatch(/127\.0\.0\.1|token=|npx|explore-anything remote/);
  });

  it("talks to a running app", async () => {
    const token = randomUUID();
    const port = await fakeApp(token);
    const bridge = new WsBridge({ readRuntime: async () => ({ port, token, pid: process.pid, version: "t" }), launch: async () => {} });
    expect(await bridge.send({ op: "ping" })).toEqual({ ok: true, result: { echo: "ping" } });
    bridge.close();
  });

  it("launches the app when it isn't running, then connects", async () => {
    const token = randomUUID();
    const port = await fakeApp(token);
    let launched = false;
    const bridge = new WsBridge({
      readRuntime: async () => (launched ? { port, token, pid: process.pid, version: "t" } : undefined),
      launch: async () => {
        launched = true;
      },
    });
    expect((await bridge.send({ op: "ping" })).ok).toBe(true);
    bridge.close();
  });

  it("reports unavailable when the app never starts", async () => {
    const bridge = new WsBridge({ readRuntime: async () => undefined, launch: async () => {}, launchTimeoutMs: 400 });
    const r = await bridge.send({ op: "ping" });
    expect(r).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});
