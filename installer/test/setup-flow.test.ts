import { startRemote } from "../src/background.ts";
vi.mock("../src/background.ts", () => ({ startRemote: vi.fn(async () => true) }));
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const spin = { start: vi.fn((m: string) => calls.push("start:" + m)), stop: vi.fn((m: string) => calls.push("stop:" + m)), error: vi.fn((m: string) => calls.push("error:" + m)) };
let saved: unknown[] = [];
const installBox = vi.fn(async (_b: unknown) => { calls.push("remote"); });

vi.mock("@clack/prompts", () => ({
  intro: vi.fn(), cancel: vi.fn(), isCancel: () => false, multiselect: vi.fn(),
  outro: vi.fn((m: string) => calls.push("outro:" + m)),
  spinner: () => spin,
  log: { info: vi.fn(), warn: vi.fn((m: string) => calls.push("warn:" + m)), error: vi.fn((m: string) => calls.push("error-log:" + m)), step: vi.fn((m: string) => calls.push("step:" + m)) },
}));
vi.mock("../src/ssh.ts", () => ({
  discoverBoxes: () => saved, distinctBoxes: (b: unknown[]) => b, installBox: (b: unknown) => installBox(b),
  resolveBox: (agent: string, host: string) => ({ agent, host }),
}));
vi.mock("../src/agents.ts", () => ({ detect: async () => [], filterAgents: (a: unknown[]) => a }));
vi.mock("../src/app.ts", () => ({ downloadApp: async () => "/Apps/Explore Anything.app", installLocalApp: async () => "/Apps/Explore Anything.app", hasApp: () => true }));
vi.mock("../src/claude.ts", () => ({ addClaudeSettings: async () => {} }));
vi.mock("../src/mcp.ts", () => ({ configureMcp: () => ({ ok: true }) }));
vi.mock("../src/record.ts", async (real) => ({ ...(await real<object>()), readRecord: async () => ({appPath:"/Apps/Explore Anything.app"}), writeRecord: async () => {} }));
vi.mock("../src/remote.ts", () => ({ checkConnectUrl: (u: string) => u, hostOf: (u: string) => u, removeConnect: async () => {}, writeConnect: async () => {} }));
vi.mock("../src/server-file.ts", () => ({ installServerFile: async () => "/s.mjs" }));
vi.mock("../src/skill.ts", () => ({ installSkill: async () => ({ installed: [], failed: [] }) }));
vi.mock("../src/node-path.ts", () => ({ stableNodePath: () => "/node" }));

import { setup } from "../src/commands/setup.ts";
import { parse } from "../src/args.ts";
import * as agents from "../src/agents.ts";

const claude = { id: "claude-code", name: "Claude Code" };

describe("setup with local + remote agents", () => {
  beforeEach(() => {
    calls.length = 0;
    process.exitCode = undefined;
    installBox.mockReset().mockImplementation(async () => { calls.push("remote"); });
    saved = [{ agent: "hermes", host: "box" }];
    Object.defineProperty(process.stdin, "isTTY", { value: true, configurable: true });
    vi.spyOn(agents, "detect").mockResolvedValue([claude] as never);
  });

  it("local + remote: quiet local step, one success after remote, no /reload-mcp", async () => {
    const { multiselect } = await import("@clack/prompts");
        vi.mocked(multiselect).mockResolvedValue(["claude-code", "ssh-0"] as never);
    await setup(parse(["--app", "/Apps/Explore Anything.app"]));
    const out = calls.join("\n");
    expect(out).not.toContain("Explore Anything is installed!");
    expect(out.indexOf("stop:Set up Claude Code")).toBeLessThan(out.indexOf("remote"));
    expect(out.indexOf("remote")).toBeLessThan(out.indexOf("outro:Explore Anything is installed."));
    expect(startRemote).toHaveBeenCalledWith("/Apps/Explore Anything.app");
    expect(out).toContain("Restart Claude Code and Hermes.");
    expect(out).not.toContain("reload-mcp");
    expect(process.exitCode).toBeUndefined();
  });

  it("remote failure is reported, exit code is set, local success is kept", async () => {
    const { multiselect } = await import("@clack/prompts");
        vi.mocked(multiselect).mockResolvedValue(["claude-code", "ssh-0"] as never);
    installBox.mockRejectedValue(Error("Remote setup failed on box. Check the output above."));
    await setup(parse(["--app", "/Apps/Explore Anything.app"]));
    const out = calls.join("\n");
    expect(out).toContain("error-log:Remote setup failed on box");
    expect(out).toContain("outro:Claude Code is set up here, but not on box.");
    expect(out).not.toContain("Explore Anything is installed");
    expect(process.exitCode).toBe(1);
  });
});
