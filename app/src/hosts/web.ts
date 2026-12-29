import type { Request } from "@explore/protocol";
import type { WorkspaceRuntime } from "@explore/workspace";
import { requestServer } from "@explore/workspace/serve";

/**
 * Serves requests to this browser tab from Explore Anything's local server (server/src/browser). A dropped
 * connection (the computer slept) is picked up again; if Explore Anything has stopped, the lesson still works.
 */
export function connectWeb(window: string, runtime: WorkspaceRuntime) {
  let socket: WebSocket | undefined;
  let closed = false;
  let wait = 500;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let workspace: string | undefined;
  const send = (message: unknown) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message));
  const serve = requestServer(runtime, (id, body) => send({ type: "respond", id, body }));

  function connect() {
    const mine = (socket = new WebSocket(`ws://${location.host}/page?window=${encodeURIComponent(window)}`));
    mine.addEventListener("open", () => {
      wait = 500;
      if (workspace) send({ type: "bind", workspace });
      send({ type: "ready" });
    });
    mine.addEventListener("message", (e) => {
      const { id, body } = JSON.parse(String(e.data)) as { id: string; body: Request };
      serve(id, body);
    });
    mine.addEventListener("close", () => {
      if (closed) return;
      timer = setTimeout(connect, wait);
      wait = Math.min(wait * 2, 15_000);
    });
  }
  return {
    start: connect,
    /** Keeps Explore Anything's routing in step with the lesson this tab shows. */
    bind(id: string) {
      workspace = id;
      send({ type: "bind", workspace });
    },
    stop() {
      closed = true;
      clearTimeout(timer);
      socket?.close();
    },
  };
}
