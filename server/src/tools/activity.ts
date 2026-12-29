import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ToolContext } from "./context.ts";
import { fromResponse } from "./result.ts";
import { workspaceField } from "./shapes.ts";

export function registerActivityTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    "read_activity",
    {
      title: "Read learner activity",
      description:
        "What the learner did since you last looked: `at` (the step they're on and whether its task is done), `changes` (net {from, to} per lesson value, or \"component.property\"), `tasks` (attempts and options picked), `unwritten` (planned steps you haven't written) and `events` (readable lines: answers, goals met, steps visited, anything they flagged as off). Call it at the start of every reply while a lesson is open, and respond to what they actually did. If they flagged a step, check it and fix it with write_step.",
      inputSchema: { ...workspaceField },
      annotations: { readOnlyHint: true },
    },
    async ({ workspace }) => fromResponse(await ctx.bridge.send({ op: "read_activity", workspace: ctx.session.resolve(workspace) })),
  );

  server.registerTool(
    "act",
    {
      title: "Run a component action",
      description:
        "Runs a named action a component declares (see list_kits), e.g. launching a projectile or starting a simulation.",
      inputSchema: { ...workspaceField, component: z.string(), action: z.string() },
    },
    async ({ workspace, component, action }) =>
      fromResponse(await ctx.bridge.send({ op: "act", workspace: ctx.session.resolve(workspace), component, action })),
  );
}
