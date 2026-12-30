import { describe, expect, it } from "vitest";
import { filterAgents, type Agent } from "../src/agents.ts";
import { parse } from "../src/args.ts";

const agents: Agent[] = [
  { id: "claude-code", name: "Claude Code", skill: "claude-code" },
  { id: "codex", name: "Codex", skill: "codex" },
  { id: "cursor", name: "Cursor" },
];

describe("filterAgents", () => {
  it("keeps everything by default (opt-out)", () => {
    expect(filterAgents(agents)).toHaveLength(3);
  });
  it("supports --only and --exclude by id or name", () => {
    expect(filterAgents(agents, "claude-code, codex").map((a) => a.id)).toEqual(["claude-code", "codex"]);
    expect(filterAgents(agents, undefined, "cursor").map((a) => a.id)).toEqual(["claude-code", "codex"]);
    expect(filterAgents(agents, "Claude Code").map((a) => a.id)).toEqual(["claude-code"]);
  });
});

it("knows the desktop apps by what people call them", () => {
  const all: Agent[] = [...agents, { id: "claude-desktop", name: "Claude Desktop" }];
  expect(filterAgents(all, "chatgpt,claude").map((a) => a.id)).toEqual(["codex", "claude-desktop"]);
});

describe("parse", () => {
  it("defaults to setup", () => {
    expect(parse([]).command).toBe("setup");
    expect(parse(["-y", "--app", "/tmp/Explore Anything.app"])).toMatchObject({ command: "setup", yes: true, app: "/tmp/Explore Anything.app" });
  });
  it("knows remove --purge, status and help", () => {
    expect(parse(["remove", "--purge"])).toMatchObject({ command: "remove", purge: true });
    expect(parse(["status"]).command).toBe("status");
    expect(parse(["--help"]).command).toBe("help");
  });
  it("rejects unknown commands", () => {
    expect(() => parse(["install-everything"])).toThrow(/Unknown command/);
  });
});
