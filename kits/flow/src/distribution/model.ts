/**
 * flow.distribution, the numbers: a pool handed out by share, then rounds in
 * which each recipient passes on part of what it just got and keeps the rest.
 * Everything is worked out from the playhead `at`, so scrubbing is exact and
 * the total is conserved in every frame: pool left + held + in transit = pool.
 *
 * Hop 0 (at 0 → 1) hands the pool out. Hop k (at k → k+1) is spending round k:
 * each recipient sends `spend` of what it got in the hop before through the hub,
 * where it is shared out again by `earns`, and keeps the rest.
 */

export interface Inputs {
  pool: number;
  /** Weights, one per recipient; normalised here. */
  shares: number[];
  /** Fraction of fresh money each passes on per round, 0–1. */
  spend: number[];
  /** Weights for who gets each round's spending; normalised here. */
  earns: number[];
  rounds: number;
  at: number;
}

/** One stream of money in a hop: `amount` from `from` to `to` (from -1 is the pool). */
export interface Stream {
  from: number;
  to: number;
  amount: number;
  /** How many dots carry it. */
  dots: number;
}

export interface Plan {
  n: number;
  pool: number;
  rounds: number;
  shares: number[];
  earns: number[];
  spend: number[];
  /** fresh[k][i]: what i received in hop k. */
  fresh: number[][];
  /** streams[k]: the money moving in hop k. */
  streams: Stream[][];
  /** Everything received once every round has run. */
  end: number;
  /** What would be received if rounds went on for ever; null when nothing leaks. */
  limit: number | null;
}

/** About this many dots carry the whole pool. */
export const DOTS = 30;
const MAX_PER_STREAM = 10;
/** Dots leave over the first STAGGER of a hop and each flies for TRAVEL. */
export const STAGGER = 0.3;
export const TRAVEL = 0.6;
/** Amounts leave and land over this much of a hop, as their dot sets off and arrives. */
const BLEND = 0.06;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Weights as fractions; all zero stays all zero (nothing is handed out). */
export function normalise(ws: number[]): number[] {
  const t = sum(ws.map((w) => Math.max(0, w)));
  return t > 0 ? ws.map((w) => Math.max(0, w) / t) : ws.map(() => 0);
}

function dotsFor(amount: number, pool: number): number {
  if (pool <= 0 || amount <= pool * 1e-4) return 0;
  return Math.max(1, Math.min(MAX_PER_STREAM, Math.round((amount / pool) * DOTS)));
}

export function plan(x: Omit<Inputs, "at">): Plan {
  const n = x.shares.length;
  const pool = Math.max(0, x.pool);
  const rounds = Math.max(0, Math.floor(x.rounds));
  const shares = normalise(x.shares);
  const earns = normalise(x.earns);
  const spend = x.spend.map(clamp01);
  const alloc = shares.map((f) => pool * f);
  const fresh = [alloc];
  const streams: Stream[][] = [alloc.map((amount, to) => ({ from: -1, to, amount, dots: dotsFor(amount, pool) }))];
  for (let k = 1; k <= rounds; k++) {
    const prev = fresh[k - 1]!;
    const hop: Stream[] = [];
    const next = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      const out = prev[i]! * spend[i]!;
      for (let j = 0; j < n; j++) {
        const amount = out * earns[j]!;
        next[j]! += amount;
        if (amount > 0) hop.push({ from: i, to: j, amount, dots: dotsFor(amount, pool) });
      }
    }
    fresh.push(next);
    streams.push(hop);
  }
  const end = sum(fresh.map(sum));
  // Income y = a + earns · (spend · y), so spend · y = spend · a / (1 − spend · earns).
  const sa = sum(spend.map((r, i) => r * alloc[i]!));
  const se = sum(spend.map((r, i) => r * earns[i]!));
  const limit = se < 1 - 1e-9 ? sum(alloc) + sa / (1 - se) : sa > 0 ? null : sum(alloc);
  return { n, pool, rounds, shares, earns, spend, fresh, streams, end, limit };
}

/** When dot `k` of `n` sets off, as a fraction of its hop. */
export const departs = (k: number, n: number) => (STAGGER * (k + 0.5)) / n;

/** How much of a stream has left and how much has landed, at `f` through its hop. */
export function progress(f: number, dots: number): { left: number; landed: number } {
  if (f <= 0) return { left: 0, landed: 0 };
  if (f >= 1) return { left: 1, landed: 1 };
  if (dots === 0) return { left: smooth(f / 0.5), landed: smooth((f - 0.4) / 0.5) };
  let left = 0;
  let landed = 0;
  for (let k = 0; k < dots; k++) {
    const d = departs(k, dots);
    left += smooth((f - d) / BLEND);
    landed += smooth((f - d - TRAVEL + BLEND) / BLEND);
  }
  return { left: left / dots, landed: landed / dots };
}

/** A dot in flight: stream `s` of hop `hop`, dot `k`, `t` of the way (0–1). */
export interface Flying {
  hop: number;
  stream: number;
  k: number;
  t: number;
}

export interface Frame {
  /** The playhead, held to 0 … rounds + 1. */
  at: number;
  hop: number;
  /** Fraction through the current hop. */
  f: number;
  /** Pool still to hand out, by recipient's slice. */
  poolLeft: number[];
  /** Kept for good (settled) and fresh (still to spend), per recipient. */
  kept: number[];
  fresh: number[];
  received: number[];
  /** Money that has come through the hub so far (spending rounds). */
  spent: number;
  inTransit: number;
  flying: Flying[];
}

export function frame(p: Plan, at: number): Frame {
  const A = Math.max(0, Math.min(p.rounds + 1, Number.isFinite(at) ? at : p.rounds + 1));
  const hop = Math.min(p.rounds, Math.floor(A));
  const f = A - hop;
  const n = p.n;
  const kept = new Array<number>(n).fill(0);
  const received = new Array<number>(n).fill(0);
  let spent = 0;
  // Hops already over.
  for (let k = 0; k < hop; k++) {
    for (let i = 0; i < n; i++) {
      received[i]! += p.fresh[k]![i]!;
      // Spending round k settles, for good, the part of hop k − 1's money each kept.
      if (k > 0) kept[i]! += p.fresh[k - 1]![i]! * (1 - p.spend[i]!);
    }
    if (k > 0) spent += sum(p.fresh[k]!);
  }
  // Kept parts only settle when a round actually runs; before hop 1 everything is fresh.
  const fresh = hop === 0 ? new Array<number>(n).fill(0) : [...p.fresh[hop - 1]!];
  const poolLeft = p.shares.map((s) => (hop === 0 ? p.pool * s : 0));
  const leftBy = new Array<number>(n).fill(0);
  const outBy = new Array<number>(n).fill(0);
  let inTransit = 0;
  const flying: Flying[] = [];
  p.streams[hop]!.forEach((st, si) => {
    const pr = progress(f, st.dots);
    inTransit += st.amount * (pr.left - pr.landed);
    received[st.to]! += st.amount * pr.landed;
    if (hop > 0) spent += st.amount * pr.landed;
    if (st.from < 0) poolLeft[st.to]! -= st.amount * pr.left;
    else {
      leftBy[st.from]! += st.amount * pr.left;
      outBy[st.from]! += st.amount;
    }
    for (let k = 0; k < st.dots; k++) {
      const t = (f - departs(k, st.dots)) / TRAVEL;
      if (t > 0 && t < 1) flying.push({ hop, stream: si, k, t });
    }
  });
  const arriving = new Array<number>(n).fill(0);
  p.streams[hop]!.forEach((st) => (arriving[st.to]! += st.amount * progress(f, st.dots).landed));
  if (hop > 0) {
    for (let i = 0; i < n; i++) {
      // As i's money leaves, the part it keeps settles at the same pace.
      const gone = outBy[i]! > 0 ? leftBy[i]! / outBy[i]! : f >= 1 ? 1 : smooth(f / STAGGER);
      const old = fresh[i]!;
      kept[i]! += old * (1 - p.spend[i]!) * gone;
      fresh[i] = old * (1 - gone);
    }
  }
  for (let i = 0; i < n; i++) fresh[i]! += arriving[i]!;
  return { at: A, hop, f, poolLeft: poolLeft.map((v) => Math.max(0, v)), kept, fresh, received, spent, inTransit, flying };
}

/** What each recipient holds now. */
export const holds = (fr: Frame) => fr.kept.map((k, i) => k + fr.fresh[i]!);
export const total = (fr: Frame) => sum(fr.received);

/**
 * The columns' scale: a full column is the whole pool. It depends on the pool alone, never on
 * the split or the spending, so moving a share moves only the columns, in the same frame, and
 * nothing rescales or settles once the learner lets go. (Every column fits: no recipient can
 * hold more than the pool, as pool = left + held + in transit.)
 */
export const columnScale = (p: Pick<Plan, "pool">): number => p.pool;
