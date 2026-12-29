import type { Recipes } from "../recipes.ts";
import type { Registry } from "@explore/engine";
import type { KitManifest } from "@explore/protocol";
import type { Bridge } from "../bridge.ts";
import type { Session } from "../session.ts";

/** What every tool handler can use. */
export interface ToolContext {
  bridge: Bridge;
  session: Session;
  registry: Registry;
  kits: readonly KitManifest[];
  recipes: Recipes;
}
