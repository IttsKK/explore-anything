import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";

const select = vi.fn();
const spawn = vi.fn();
vi.mock("@clack/prompts", () => ({ select, isCancel: (v: unknown) => typeof v === "symbol", log: { info: vi.fn(), step: vi.fn(), error: vi.fn() } }));
vi.mock("node:child_process", async (real) => ({ ...(await real<object>()), spawn }));
const { getAgent, installCommand, OFFERS, startsWith } = await import("../src/get-agent.ts");

const exits = (code: number) => spawn.mockReturnValue({ on: (event: string, done: (c: number) => void) => void (event === "exit" && done(code)) });
beforeEach(() => { vi.clearAllMocks(); process.exitCode = undefined; });

it("installs what was picked, without its installer starting it", async () => {
  select.mockResolvedValue("codex");
  exits(0);
  expect(await getAgent()).toMatchObject({ agent: { id: "codex" }, command: "codex" });
  expect(spawn.mock.calls[0]![2].env.CODEX_NON_INTERACTIVE).toBe("1");
});

it("installs nothing unless one is picked", async () => {
  for (const answer of ["none", Symbol("cancelled")]) {
    select.mockResolvedValue(answer);
    expect(await getAgent()).toBeUndefined();
  }
  expect(spawn).not.toHaveBeenCalled();
});

it("connects nothing when the install fails", async () => {
  select.mockResolvedValue("claude-code");
  exits(1);
  expect(await getAgent()).toBeUndefined();
  expect(process.exitCode).toBe(1);
  process.exitCode = undefined;
});

it("says what each costs, and what to type to start it", () => {
  const claude = OFFERS[0]!;
  expect(OFFERS.every((o) => /plan/.test(o.hint))).toBe(true);
  expect(installCommand(claude, "darwin")[1][1]).toContain("pipefail");
  expect(installCommand(claude, "win32")[0]).toBe("powershell");
  expect(startsWith(claude, "/usr/bin", "darwin")).toBe("~/.local/bin/claude");
  expect(startsWith(claude, ["/usr/bin", join(homedir(), ".local/bin")].join(delimiter), "darwin")).toBe("claude");
});
