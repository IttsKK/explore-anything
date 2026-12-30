import { expect, it } from "vitest";
import { mergeAgents } from "../src/record.ts";

const claude = { id: "claude-code", name: "Claude Code", mcp: true, skill: "claude-code", settings: true };

it("keeps agents connected before when another is added later", () => {
  const added = { id: "antigravity", name: "Antigravity", mcp: true };
  expect(mergeAgents([claude], [added])).toEqual([claude, added]);
  expect(mergeAgents(undefined, [added])).toEqual([added]);
});

it("updates an agent set up again, and doesn't forget it when that fails", () => {
  expect(mergeAgents([claude], [{ id: "claude-code", name: "Claude Code", mcp: false }])).toEqual([claude]);
});
