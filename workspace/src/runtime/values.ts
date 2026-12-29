import type { Scalar } from "@explore/protocol";

/** Latest published property values per component. Not reactive on purpose: read on demand. */
export class Values {
  private readonly byItem = new Map<string, Record<string, Scalar>>();

  /** Merges values; null clears a property that no longer applies. */
  set(id: string, values: Record<string, Scalar | null>): void {
    const next: Record<string, Scalar> = { ...this.byItem.get(id) };
    for (const [k, v] of Object.entries(values)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    this.byItem.set(id, next);
  }

  get = (id: string, property: string): Scalar | undefined => this.byItem.get(id)?.[property];

  of(id: string): Record<string, Scalar> {
    return this.byItem.get(id) ?? {};
  }

  drop(id: string): void {
    this.byItem.delete(id);
  }

  clear(): void {
    this.byItem.clear();
  }
}
