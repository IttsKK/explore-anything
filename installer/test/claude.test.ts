import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { addClaudeSettings, removeClaudeSettings } from "../src/claude.ts";
import { scratch } from "../../test/scratch.ts";

describe("Claude Code settings", () => {
  let dir: string;
  const settings = () => JSON.parse(readFileSync(join(dir, "settings.json"), "utf8"));
  beforeEach(() => {
    dir = scratch("claude");
    process.env.CLAUDE_CONFIG_DIR = dir;
  });

  const theirs = { hooks: [{ type: "command", command: "echo mine" }] };
  const oldHook = { hooks: [{ type: "command", command: '"/usr/bin/node" "/h/.explore-anything/bin/server.mjs" hook' }] };

  it("allows Explore Anything's tools once, adds no hook, and keeps the user's other settings and hooks", async () => {
    writeFileSync(join(dir, "settings.json"), JSON.stringify({ model: "x", hooks: { UserPromptSubmit: [theirs], Stop: [] } }));
    await addClaudeSettings();
    await addClaudeSettings();
    const s = settings();
    expect(s.model).toBe("x");
    expect(s.hooks).toEqual({ UserPromptSubmit: [theirs], Stop: [] });
    expect(s.permissions.allow).toEqual(["mcp__explore-anything"]);
  });

  it("clears the prompt hook earlier versions added", async () => {
    writeFileSync(join(dir, "settings.json"), JSON.stringify({ hooks: { UserPromptSubmit: [theirs, oldHook] } }));
    await addClaudeSettings();
    expect(settings().hooks).toEqual({ UserPromptSubmit: [theirs] });
  });

  it("removes only itself, old hook included", async () => {
    writeFileSync(join(dir, "settings.json"), JSON.stringify({ hooks: { UserPromptSubmit: [oldHook] } }));
    await addClaudeSettings();
    await removeClaudeSettings();
    expect(settings()).toEqual({});
  });
});
