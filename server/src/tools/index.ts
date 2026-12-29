import { project } from "@explore/protocol";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerActivityTools } from "./activity.ts";
import type { ToolContext } from "./context.ts";
import { registerKitTools } from "./kits.ts";
import { registerLessonTools } from "./lessons.ts";
import { registerShareTool } from "./share.ts";
import { registerStepTools } from "./steps.ts";
import { registerWorkspaceTools } from "./workspace.ts";

export type { ToolContext } from "./context.ts";

export function registerTools(server: McpServer, ctx: ToolContext): void {
  registerKitTools(server, ctx);
  registerWorkspaceTools(server, ctx);
  registerStepTools(server, ctx);
  registerActivityTools(server, ctx);
  registerLessonTools(server, ctx);
  // Links only work once the site is up.
  if (project.published) registerShareTool(server, ctx);
}
