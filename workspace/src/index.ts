import type { KitUI } from "@explore/kit-core";
import type { Workspace } from "@explore/protocol";
import type { Host } from "./host.ts";
import { WorkspaceRuntime } from "./runtime/runtime.svelte.ts";

export type { Host } from "./host.ts";
export { WorkspaceRuntime } from "./runtime/runtime.svelte.ts";
export { requestServer } from "./runtime/serve.ts";
export { default as WorkspaceView } from "./WorkspaceView.svelte";

export function createRuntime(opts: { kits: KitUI[]; host: Host; workspace?: Workspace }): WorkspaceRuntime {
  return new WorkspaceRuntime(opts);
}
