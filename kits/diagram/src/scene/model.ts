import { namePlace, type Shape } from "./glyphs.ts";
import { gridColumns, type GroupInput, type NamePlace, type SceneLayout } from "./layout.ts";
import { patternPairs, roundCount, roundShown, roundsOf, visibleCount, wholeCount, type Pair } from "./links.ts";
import type { SceneDisplay, SceneState, ToneName } from "./spec.ts";
import { itemName } from "./words.ts";

/** One item as drawn: which glyph, solid or hollow, and its name. */
export interface DrawItem {
  key: string;
  group: string;
  index: number;
  shape: Shape;
  tone: ToneName;
  solid: boolean;
  name: string | undefined;
  place: NamePlace;
  /** Sits this round out (a bye): drawn faint. */
  out: boolean;
}

/** One link as drawn, between two item keys. */
export interface DrawLink {
  key: string;
  set: string;
  a: string;
  b: string;
  style: "line" | "dashed" | "arrow";
  tone: ToneName;
  /** The latest link of a reveal still under way. */
  newest: boolean;
  /** Bows round the items between, along this line of items (row or column). */
  along: "row" | "column" | undefined;
  group: string;
  /** One game of a round shown on its own: its ends glide round to the next round's places. */
  glides: boolean;
  /** Touches the item in focus. */
  lit: boolean;
  /** Pushed back while another item is in focus. */
  faded: boolean;
  /** A short tag along it, e.g. which round a focused item's game is in. */
  tag: string | undefined;
  /** How far along from a to b the tag sits: nearer the far end, where the focused item's links fan apart. */
  tagAt: number;
}

export interface SceneModel {
  items: DrawItem[];
  links: DrawLink[];
  /** Items joined by the newest link, lit up softly. */
  hot: Set<string>;
  /** `{id}` values for labels and notes: group counts and links drawn. */
  counts: Record<string, number>;
  /** Checkable properties, as published. */
  values: Record<string, number>;
  groups: GroupInput[];
  /** Groups joined by links, as [from, to] indexes, for the layout to face them. */
  linked: [number, number][];
  /** Items the learner can tap to isolate their links: item key → the link sets it focuses. */
  taps: Map<string, string[]>;
  /** Item keys in focus. */
  focused: Set<string>;
}

/** The most items for which a focused item's games are each tagged with their round; past that they crowd. */
const TAGGED = 10;

export const itemKey = (group: string, i: number) => `${group}:${i}`;

/**
 * Which items are solid: the first `filled` of them, or, for 'staircase' in a grid of `cols`
 * columns, those on or right of a diagonal that splits the rectangle into two equal staircases.
 */
function solidity(filled: number | "staircase" | undefined, n: number, cols: number | undefined): (i: number) => boolean {
  if (filled === undefined) return () => true;
  if (filled !== "staircase") return (i) => i < Math.min(n, wholeCount(filled));
  const c = cols ?? n;
  const rows = Math.ceil(n / c);
  const shift = Math.max(0, c - rows);
  return (i) => (i % c) - Math.floor(i / c) >= shift;
}

/** Everything the view draws, worked out from the state alone. */
export function sceneModel(state: SceneState, display: SceneDisplay): SceneModel {
  const counts: Record<string, number> = {};
  const values: Record<string, number> = {};
  const items: DrawItem[] = [];
  const byId = new Map(state.groups.map((g) => [g.id, g]));

  for (const g of state.groups) {
    const n = wholeCount(g.count);
    counts[g.id] = n;
    values[`groups.${g.id}.count`] = n;
    const isSolid = solidity(g.filled, n, g.layout === "grid" ? gridColumns({ count: n, columns: g.columns === undefined ? undefined : Math.max(1, Math.round(g.columns)) }) : undefined);
    const solid = Array.from({ length: n }, (_, i) => isSolid(i)).filter(Boolean).length;
    if (g.filled !== undefined) values[`groups.${g.id}.filled`] = solid;
    const place = namePlace(g.shape, g.layout, display.labels && g.itemLabels !== "none");
    for (let i = 0; i < n; i++) {
      items.push({
        key: itemKey(g.id, i),
        group: g.id,
        index: i,
        shape: g.shape,
        tone: g.tone,
        solid: isSolid(i),
        name: g.itemLabels === "none" ? undefined : itemName(g.itemLabels, i),
        place,
        out: false,
      });
    }
  }

  const links: DrawLink[] = [];
  const hot = new Set<string>();
  const taps = new Map<string, string[]>();
  const focused = new Set<string>();
  const out = new Set<string>();
  for (const l of state.links) {
    const from = byId.get(l.in);
    const to = l.to === undefined ? undefined : byId.get(l.to);
    if (!from) continue;
    const n = counts[from.id]!;
    const all = patternPairs(l, n, to ? counts[to.id] : undefined);
    // 'rounds' with a round: that round's games alone, each keyed by its slot so it turns to the next round's place.
    const rounds = l.pattern === "rounds" && !to ? roundsOf(n) : undefined;
    const round = rounds && l.round !== undefined ? roundShown(l.round, n) : undefined;
    const one = round === undefined ? undefined : round > 0 ? rounds![round - 1]! : { pairs: [] as Pair[], slots: [] as number[], bye: undefined };
    const pairs = one ? one.pairs : all;
    const shown = visibleCount(l.shown, pairs.length);
    counts[l.id] = shown;
    values[`links.${l.id}.shown`] = shown;
    values[`links.${l.id}.total`] = all.length;
    if (rounds) values[`links.${l.id}.rounds`] = roundCount(n);
    if (round !== undefined) {
      values[`links.${l.id}.round`] = round;
      values[`links.${l.id}.bye`] = one!.bye === undefined ? 0 : one!.bye + 1;
      if (one!.bye !== undefined) out.add(itemKey(from.id, one!.bye));
    }
    const tappable = l.tap && !to && (l.pattern === "all-pairs" || l.pattern === "rounds");
    const focus = l.focus === undefined ? 0 : Math.round(l.focus);
    const who = focus >= 1 && focus <= n ? focus - 1 : undefined;
    if (tappable || l.focus !== undefined) values[`links.${l.id}.focus`] = who === undefined ? 0 : who + 1;
    if (tappable) for (let i = 0; i < n; i++) taps.set(itemKey(from.id, i), [...(taps.get(itemKey(from.id, i)) ?? []), l.id]);
    if (who !== undefined) focused.add(itemKey(from.id, who));
    // Which round each game falls in, to tag a focused item's games when every round is drawn.
    const roundOf = rounds && round === undefined && who !== undefined && n <= TAGGED ? new Map(rounds.flatMap((r, k) => r.pairs.map(([a, b]) => [`${Math.min(a, b)}-${Math.max(a, b)}`, k + 1] as const))) : undefined;
    // Mid-reveal, the latest link stands out; once they're all in, the picture settles.
    const revealing = l.shown !== undefined && shown > 0 && shown < pairs.length;
    const along = !to && (from.layout === "row" || from.layout === "column") ? from.layout : undefined;
    let touching = 0;
    pairs.slice(0, shown).forEach(([a, b], i) => {
      const lit = who !== undefined && a === who;
      const litB = who !== undefined && !to && b === who;
      // With an item in focus, its links carry the accent; the newest of a reveal only when it's one of them.
      const newest = revealing && i === shown - 1 && (who === undefined || lit || litB);
      const ka = itemKey(from.id, a);
      const kb = itemKey((to ?? from).id, b);
      if (newest) hot.add(ka).add(kb);
      if (lit || litB) touching++;
      const r = roundOf?.get(`${Math.min(a, b)}-${Math.max(a, b)}`);
      links.push({
        key: one ? `${l.id}:slot${one.slots[i]}` : `${l.id}:${a}-${b}`,
        set: l.id,
        a: ka,
        b: kb,
        style: l.style,
        tone: l.tone,
        newest,
        along,
        group: from.id,
        glides: !!one,
        lit: lit || litB,
        faded: who !== undefined && !(lit || litB),
        tag: (lit || litB) && r !== undefined ? `R${r}` : undefined,
        tagAt: lit ? 0.64 : 0.36,
      });
    });
    if (tappable || l.focus !== undefined) values[`links.${l.id}.focused`] = touching;
  }
  for (const it of items) it.out = out.has(it.key);

  const groups: GroupInput[] = state.groups.map((g) => ({
    id: g.id,
    count: counts[g.id]!,
    layout: g.layout,
    // A live column count may pass through fractions while it glides; rows stay whole.
    columns: g.columns === undefined ? undefined : Math.max(1, Math.round(g.columns)),
    names: namePlace(g.shape, g.layout, display.labels && g.itemLabels !== "none"),
    rowNames: display.labels && g.rowLabels !== "none" && (g.layout === "steps" || g.layout === "grid"),
    labelled: display.labels && !!g.label,
    arcs: state.links.some((l) => l.in === g.id && l.to === undefined && l.pattern !== "chain"),
    notesAbove: display.labels ? state.notes.filter((n) => n.group === g.id && n.place === "above").length : 0,
    notesBelow: display.labels ? state.notes.filter((n) => n.group === g.id && n.place === "below").length : 0,
  }));
  const index = new Map(state.groups.map((g, i) => [g.id, i]));
  const linked = state.links.flatMap((l): [number, number][] => (l.to !== undefined && index.has(l.in) && index.has(l.to) ? [[index.get(l.in)!, index.get(l.to)!]] : []));
  return { items, links, hot, counts, values, groups, linked, taps, focused };
}

/** The layout as flat numbers, keyed, for gliding: every item, name, label and note. */
export function targets(layout: SceneLayout): Record<string, number> {
  const out: Record<string, number> = { size: layout.size };
  const put = (key: string, p: { x: number; y: number }) => {
    out[`${key}.x`] = p.x;
    out[`${key}.y`] = p.y;
  };
  for (const g of layout.groups) {
    g.items.forEach((p, i) => put(itemKey(g.id, i), p));
    g.names.forEach((p, i) => put(`name:${itemKey(g.id, i)}`, p));
    g.rows.forEach((p, i) => put(`row:${g.id}:${i}`, p));
    put(`label:${g.id}`, g.label);
    g.above.forEach((p, i) => put(`above:${g.id}:${i}`, p));
    g.below.forEach((p, i) => put(`below:${g.id}:${i}`, p));
    out[`room:${g.id}`] = g.arcRoom;
  }
  layout.top.forEach((p, i) => put(`top:${i}`, p));
  layout.bottom.forEach((p, i) => put(`bottom:${i}`, p));
  return out;
}

/**
 * Where each gliding link's ends should be: on its items. Glided with everything else, so a
 * round's games turn round the circle to the next round's places instead of popping.
 */
export function endTargets(m: SceneModel, layout: SceneLayout): Record<string, number> {
  const place = new Map<string, { x: number; y: number }>();
  for (const g of layout.groups) g.items.forEach((p, i) => place.set(itemKey(g.id, i), p));
  const out: Record<string, number> = {};
  for (const l of m.links) {
    if (!l.glides) continue;
    for (const [end, item] of [["a", l.a], ["b", l.b]] as const) {
      const p = place.get(item);
      if (!p) continue;
      out[`end:${l.key}:${end}.x`] = p.x;
      out[`end:${l.key}:${end}.y`] = p.y;
    }
  }
  return out;
}

/** A sentence for screen readers: what the scene shows. */
export function describe(state: SceneState, m: SceneModel): string {
  const groups = state.groups.map((g) => `${m.counts[g.id]} ${g.label ? g.label.replace(/\{\s*\w+\s*\}\s*/g, "").trim() || "items" : g.shape === "person" ? "people" : `${g.shape}s`}`);
  const links = state.links.map((l) => `${m.values[`links.${l.id}.shown`]} of ${m.values[`links.${l.id}.total`]} links`);
  return [...groups, ...links].join(", ");
}
