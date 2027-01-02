import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("add-mcp", async (original) => ({ ...(await original<typeof import("add-mcp")>()), detectGlobalAgents: async () => ["cursor"] }));
const { detect, inOrder } = await import("../src/agents.ts");

describe("finding agents", () => {
  const dir = mkdtempSync(join(tmpdir(), "exa-path-"));
  afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });

  it("finds one that's installed but was never opened, by its command", async () => {
    vi.stubEnv("PATH", dir);
    expect((await detect()).map((a) => a.id)).toEqual(["cursor"]);
    const file = join(dir, process.platform === "win32" ? "agy.cmd" : "agy");
    writeFileSync(file, "");
    chmodSync(file, 0o755);
    expect((await detect()).map((a) => a.id)).toEqual(["cursor", "antigravity"]);
  });

  it("lists Claude Code and Codex first, and leaves the rest as found", () => {
    const ids = (list: string[]) => inOrder(list.map((id) => ({ id }))).map((a) => a.id);
    expect(ids(["antigravity", "claude-desktop", "codex", "cursor", "claude-code", "hermes"])).toEqual(["claude-code", "codex", "claude-desktop", "antigravity", "cursor", "hermes"]);
    expect(ids(["antigravity", "codex"])).toEqual(["codex", "antigravity"]);
  });
});
