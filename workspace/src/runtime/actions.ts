import { notFound } from "@explore/engine";

type Run = () => Promise<void>;

/** Named actions components register, e.g. "launch". */
export class Actions {
  private readonly byItem = new Map<string, Map<string, Run>>();

  register(id: string, name: string, run: Run): () => void {
    const map = this.byItem.get(id) ?? new Map<string, Run>();
    map.set(name, run);
    this.byItem.set(id, map);
    return () => {
      if (map.get(name) === run) map.delete(name);
    };
  }

  async run(id: string, name: string): Promise<void> {
    const run = this.byItem.get(id)?.get(name);
    if (!run) throw notFound(`Component "${id}" has no action "${name}" right now.`);
    await run();
  }
}
