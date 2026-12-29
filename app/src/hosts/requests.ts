import type { Request } from "@explore/protocol";
import type { WorkspaceRuntime } from "@explore/workspace";
import { requestServer } from "@explore/workspace/serve";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

interface Incoming {
  id: string;
  body: Request;
}

/**
 * Serves requests the app routes to this window, one at a time and in order,
 * then tells the app this window is ready (which also shows it).
 *
 * It listens for this window's own requests only. A listener with the default
 * target (Any) also gets requests the app sends to every other window, so with
 * two lessons open each request was handled twice (see delivery.rs).
 */
export async function serveRequests(runtime: WorkspaceRuntime): Promise<() => void> {
  const serve = requestServer(runtime, (id, body) => invoke("respond", { id, body }));
  const target = { kind: "WebviewWindow" as const, label: getCurrentWebviewWindow().label };
  const off = await listen<Incoming>("explore-anything://request", ({ payload }) => serve(payload.id, payload.body), { target });
  await invoke("ready");
  return off;
}

/** Keeps the app's routing in step with the workspace this window shows. */
export const bindWorkspace = (workspace: string) => invoke("bind", { workspace });
