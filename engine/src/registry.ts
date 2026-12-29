import type { ComponentSpec, KitManifest } from "@explore/protocol";
import { notFound } from "./failure.ts";

export interface Entry {
  kind: string;
  kit: KitManifest;
  spec: ComponentSpec;
}

/** Looks up component specs by kind ("math.plot") across all installed kits. */
export class Registry {
  readonly kits: readonly KitManifest[];
  private readonly entries = new Map<string, Entry>();

  constructor(kits: KitManifest[]) {
    this.kits = kits;
    for (const kit of kits) {
      for (const spec of kit.components) {
        const kind = `${kit.id}.${spec.type}`;
        if (this.entries.has(kind)) throw new Error(`Duplicate component kind "${kind}"`);
        this.entries.set(kind, { kind, kit, spec });
      }
    }
  }

  get(kind: string): Entry {
    const entry = this.entries.get(kind);
    if (!entry) {
      throw notFound(`Unknown component kind "${kind}". Available: ${[...this.entries.keys()].join(", ")}`);
    }
    return entry;
  }

  has(kind: string): boolean {
    return this.entries.has(kind);
  }

  all(): Entry[] {
    return [...this.entries.values()];
  }
}
