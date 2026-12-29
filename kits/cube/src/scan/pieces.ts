import { CORNERS, EDGES, FACES, problem, SOLVED, type Cube, type Face } from "../model/cube.ts";

interface Choice { piece: number; turn: number }
/** The legal cube with the lowest total cost, near enough: best pieces first, then the cheapest fix if no turns could reach it. */
export function bestCube(cost: number[][]): Cube {
  const table = (pieces: number[][]) => pieces.map((at) => pieces.map((home) => at.map((_, turn) => at.reduce((n, place, k) => n + cost[place]![FACES.indexOf(SOLVED[home[(k + turn) % at.length]!] as Face)]!, 0))));
  const solve = (pieces: number[][]) => {
    const t = table(pieces);
    const pick = assign(t.map((row) => row.map((turns) => Math.min(...turns))));
    const choice = pick.map((piece, i): Choice => ({ piece, turn: t[i]![piece]!.indexOf(Math.min(...t[i]![piece]!)) }));
    // That, or one piece turned, or two swapped in any way round.
    const of = (c: Choice[]) => c.reduce((n, { piece, turn }, i) => n + t[i]![piece]![turn]!, 0);
    const all: Choice[][] = [choice];
    const turns = pieces[0]!.length;
    for (let i = 0; i < choice.length; i++) for (let a = 0; a < turns; a++) {
      all.push(choice.map((c, k) => (k === i ? { ...c, turn: a } : c)));
      for (let j = i + 1; j < choice.length; j++) for (let b = 0; b < turns; b++) {
        all.push(choice.map((c, k) => (k === i ? { ...c, turn: a } : k === j ? { ...c, turn: b } : c)));
        all.push(choice.map((c, k) => (k === i ? { piece: choice[j]!.piece, turn: a } : k === j ? { piece: choice[i]!.piece, turn: b } : c)));
      }
    }
    return all.map((c) => ({ c, cost: of(c) })).sort((a, b) => a.cost - b.cost).slice(0, 400);
  };
  const [corners, edges] = [solve(CORNERS), solve(EDGES)];
  const draw = (c: Choice[], e: Choice[]) => {
    const out: string[] = [...SOLVED];
    for (const [pieces, choice] of [[CORNERS, c], [EDGES, e]] as const) choice.forEach(({ piece, turn }, i) => pieces[i]!.forEach((at, k, all) => { out[at] = SOLVED[pieces[piece]![(k + turn) % all.length]!]!; }));
    return out.join("");
  };
  // Corners and edges must each add up, and be swapped oddly or evenly together.
  const kind = (cube: Cube) => problem(cube);
  const good = (list: typeof corners, isCorner: boolean) => {
    const found: { c: Choice[]; cost: number; odd: boolean }[] = [];
    for (const { c, cost: n } of list) {
      const said = kind(isCorner ? draw(c, EDGES.map((_, i) => ({ piece: i, turn: 0 }))) : draw(CORNERS.map((_, i) => ({ piece: i, turn: 0 })), c));
      const odd = !!said?.includes("swapped");
      if (said && !odd) continue;
      if (!found.some((f) => f.odd === odd)) found.push({ c, cost: n, odd });
      if (found.length === 2) break;
    }
    return found;
  };
  const [cs, es] = [good(corners, true), good(edges, false)];
  const pairs = cs.flatMap((c) => es.filter((e) => e.odd === c.odd).map((e) => ({ cube: draw(c.c, e.c), cost: c.cost + e.cost }))).sort((a, b) => a.cost - b.cost);
  return pairs[0]?.cube ?? draw(corners[0]!.c, edges[0]!.c);
}

/** Cheapest one-to-one matching (Hungarian method). Returns the column for each row. */
function assign(cost: number[][]): number[] {
  const n = cost.length;
  const [u, v, p, way] = [0, 0, 0, 0].map(() => new Array<number>(n + 1).fill(0)) as [number[], number[], number[], number[]];
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const min = new Array<number>(n + 1).fill(Infinity);
    const used = new Array<boolean>(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0]!;
      let [delta, j1] = [Infinity, 0];
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1]![j - 1]! - u[i0]! - v[j]!;
        if (cur < min[j]!) { min[j] = cur; way[j] = j0; }
        if (min[j]! < delta) { delta = min[j]!; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]!]! += delta; v[j]! -= delta; } else min[j]! -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]!; p[j0] = p[j1]!; j0 = j1; } while (j0);
  }
  const out = new Array<number>(n).fill(0);
  for (let j = 1; j <= n; j++) out[p[j]! - 1] = j - 1;
  return out;
}
