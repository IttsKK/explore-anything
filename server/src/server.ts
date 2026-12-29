import { createRecipes } from "./recipes.ts";
import { Registry } from "@explore/engine";
import type { KitManifest, Settings } from "@explore/protocol";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Bridge } from "./bridge.ts";
import { instructions } from "./instructions.ts";
import { Session } from "./session.ts";
import { registerTools } from "./tools/index.ts";

export const VERSION = "0.1.0";

export interface ServerOptions {
  kits: readonly KitManifest[];
  bridge: Bridge;
  settings: Settings;
  session?: Session;
}

/** Builds the Explore Anything MCP server. Transport-agnostic: main.ts connects it to stdio. */
export function createExploreServer({ kits, bridge, settings, session = new Session() }: ServerOptions): McpServer {
  const server = new McpServer({ name: "explore-anything", title: "Explore Anything", version: VERSION }, { instructions: instructions(kits, settings) });
  registerTools(server, { bridge, session, registry: new Registry([...kits]), kits, recipes: createRecipes(kits) });
  return server;
}
