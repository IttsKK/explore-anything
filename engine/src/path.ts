/**
 * State paths like "params.a.value", "points.P.x" or "guides.0.y". Object keys
 * are plain segments; array elements are addressed by their `id`, or by
 * position when they have none.
 */
type Node = Record<string, unknown> | unknown[];

function indexOf(node: unknown[], key: string): number {
  const byId = node.findIndex((el) => (el as { id?: unknown })?.id === key);
  if (byId >= 0) return byId;
  return /^\d+$/.test(key) && Number(key) < node.length ? Number(key) : -1;
}

function child(node: unknown, key: string): unknown {
  if (Array.isArray(node)) return node[indexOf(node, key)];
  if (node && typeof node === "object") return (node as Record<string, unknown>)[key];
  return undefined;
}

export function getPath(state: unknown, path: string): unknown {
  return path.split(".").reduce(child, state);
}

/** The segment that addresses `el` at `index` in an array: its id if it has one. */
export function segmentFor(el: unknown, index: number): string {
  const id = (el as { id?: unknown })?.id;
  return typeof id === "string" ? id : String(index);
}

/** Returns a copy of `state` with the value at `path` replaced. Throws if the path doesn't exist. */
export function setPath<T>(state: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  if (head === undefined) return value as T;
  const node = state as unknown as Node;
  if (Array.isArray(node)) {
    const index = indexOf(node, head);
    if (index < 0) throw new Error(`No element "${head}"`);
    return node.with(index, rest.length ? setPath(node[index], rest.join("."), value) : value) as unknown as T;
  }
  if (!node || typeof node !== "object" || !(head in node)) throw new Error(`No "${head}" in state`);
  const next = rest.length ? setPath((node as Record<string, unknown>)[head], rest.join("."), value) : value;
  return { ...(node as Record<string, unknown>), [head]: next } as T;
}
