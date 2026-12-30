import { beforeEach, expect, it, vi } from "vitest";

const upsertServer = vi.fn((id: string) => ({ success: true, path: `/x/${id}` }));
const removeServer = vi.fn((_id: string) => ({ success: true }));
vi.mock("add-mcp", () => ({ upsertServer, removeServer }));
vi.mock("../src/codex.ts", () => ({ approveCodexTools: vi.fn() }));
const { configureMcp, unconfigureMcp } = await import("../src/mcp.ts");

beforeEach(() => vi.clearAllMocks());

it("writes both files VS Code may read, and takes both out again", () => {
  expect(configureMcp("vscode", "node", "/s.mjs")).toEqual({ ok: true });
  expect(upsertServer.mock.calls.map((c) => c[0])).toEqual(["vscode", "github-copilot-cli"]);
  expect(unconfigureMcp("vscode")).toBe(true);
  expect(removeServer.mock.calls.map((c) => c[0])).toEqual(["vscode", "github-copilot-cli"]);
});

it("writes one file for the others, and says so when it can't", () => {
  configureMcp("cursor", "node", "/s.mjs");
  expect(upsertServer).toHaveBeenCalledTimes(1);
  upsertServer.mockReturnValueOnce({ success: false, error: "read only" } as never);
  expect(configureMcp("devin", "node", "/s.mjs")).toEqual({ ok: false, error: "read only" });
});
