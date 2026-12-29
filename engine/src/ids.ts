/** Short readable ids: "plot1", "q2". */
export function nextId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (let n = 1; ; n++) {
    const id = `${prefix}${n}`;
    if (!used.has(id)) return id;
  }
}

export function workspaceId(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10).replaceAll("-", "");
  const rand = Math.random().toString(36).slice(2, 7);
  return `ws-${stamp}-${rand}`;
}
