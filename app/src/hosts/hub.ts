import { fromDocument } from "@explore/engine";
import type { WorkspaceDocument } from "@explore/protocol";
import type { WorkspaceRuntime } from "@explore/workspace";
import { requestServer } from "@explore/workspace/serve";

/**
 * Dev only: talk to the dev hub (server/scripts/hub.mjs) instead of the desktop
 * app, so a real agent can drive the renderer in a browser tab. Saves go to the
 * hub too, which writes them where the app would.
 */
export function connectHub(url: string) {
  const socket = new WebSocket(url);
  const opened = new Promise<void>((resolve) => socket.addEventListener("open", () => resolve(), { once: true }));
  const send = (message: unknown) => void opened.then(() => socket.send(JSON.stringify(message)));
  return {
    save: (doc: WorkspaceDocument) => send({ type: "save", doc }),
    serve(runtime: WorkspaceRuntime): () => void {
      const serve = requestServer(runtime, (id, body) => send({ id, body }));
      socket.addEventListener("message", (e) => {
        const message = JSON.parse(String(e.data));
        if (message.type === "restore") return void runtime.load(fromDocument(message.doc));
        serve(message.id, message.body);
      });
      return () => socket.close();
    },
  };
}
