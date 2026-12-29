import type { Request } from "@explore/protocol";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

/** How many answered request ids a window remembers, to drop a request delivered twice. */
const REMEMBER = 200;

/**
 * Serves requests to this window one at a time, in order, answering each id
 * once. A request delivered twice (it happened: every window's listener got
 * every request) must not make a second lesson or answer twice.
 */
export function requestServer(rt: WorkspaceRuntime, respond: (id: string, body: unknown) => unknown): (id: string, body: Request) => void {
  const seen = new Set<string>();
  let queue = Promise.resolve();
  return (id, body) => {
    if (seen.has(id)) return;
    seen.add(id);
    if (seen.size > REMEMBER) seen.delete(seen.values().next().value!);
    queue = queue.then(async () => {
      await respond(id, await rt.handle(body));
    });
  };
}
