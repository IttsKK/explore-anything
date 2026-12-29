import { describe, expect, it, vi } from "vitest";

// The Tauri page side, without Tauri: what it listens to and what it answers.
const calls = vi.hoisted(() => ({ listen: [] as unknown[][], invoke: [] as unknown[][] }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async (...args: unknown[]) => (calls.listen.push(args), () => {}) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async (...args: unknown[]) => void calls.invoke.push(args) }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({ getCurrentWebviewWindow: () => ({ label: "ws-a" }) }));

const { serveRequests } = await import("../src/hosts/requests.ts");

describe("a lesson window serving requests", () => {
  it("listens for its own window's requests only, and answers each request once", async () => {
    let handled = 0;
    const runtime = { handle: async () => ({ ok: true, result: { workspace: `ws-${++handled}` } }) };
    await serveRequests(runtime as never);
    const [event, handler, options] = calls.listen[0] as [string, (e: { payload: unknown }) => void, unknown];
    expect(event).toBe("explore-anything://request");
    // The default target (Any) also receives requests sent to every other window.
    expect(options).toEqual({ target: { kind: "WebviewWindow", label: "ws-a" } });

    const request = { payload: { id: "r1", body: { op: "open_workspace", title: "Boilers", plan: ["One"] } } };
    handler(request);
    handler(request);
    await vi.waitFor(() => expect(calls.invoke.filter(([cmd]) => cmd === "respond")).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(handled).toBe(1);
    expect(calls.invoke.filter(([cmd]) => cmd === "respond")).toEqual([["respond", { id: "r1", body: { ok: true, result: { workspace: "ws-1" } } }]]);
  });
});
