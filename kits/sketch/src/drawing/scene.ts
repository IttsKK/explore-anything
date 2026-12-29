import { fmt, type Hue, type Rect } from "@explore/kit-core";
import { circleOutline, lineOutline, morphOutline, NONE, pathOutline, rectOutline, type Outlined } from "./geometry.ts";
import { drawGrid, type GridDraw } from "./gridDraw.ts";
import type { TONES } from "./fields.ts";
import type { ChildShape, HandleShape, IconShape, ShapeIn, TextShape } from "./kinds.ts";
import { angleOf, apply, flipped, mul, rotation, scaleOf, scaling, translate, type Mat, type XY } from "./matrix.ts";
import { keyOf } from "./numbers.ts";
import { expandSection } from "./section.ts";

/**
 * The drawing on screen: every shape worked out in px, in draw order, with the style
 * it inherits from its groups. Pure: the view hands in the numbers to draw (values as
 * they are, or gliding) and how wide words are.
 */

export type ToneName = (typeof TONES)[number];
export interface Style {
  tone: ToneName;
  /** A real-world colour in place of the tone. */
  hue: Hue | undefined;
  /** 0 cold to 1 hot: colours it on the temperature scale instead of its tone. */
  heat: number | undefined;
  /** An exact screen colour [r, g, b], 0–255: replaces tone, hue and heat. */
  rgb: readonly [number, number, number] | undefined;
  fill: "none" | "soft" | "solid";
  line: "solid" | "dashed" | "none";
  weight: "fine" | "normal" | "bold";
  opacity: number;
  focus: boolean;
}

interface Base {
  key: string;
  id: string | undefined;
  style: Style;
  label: string | undefined;
  /** Position in the drawing, for staggered entry. */
  order: number;
}
/** An icon on screen: its centre and size in px, and its turn. */
export interface IconDraw {
  name: string;
  x: number;
  y: number;
  size: number;
  angle: number;
}
export type ShapeItem = Base & { type: "shape"; kind: "rect" | "circle" | "line" | "arrow" | "path" | "icon"; o: Outlined; icon?: IconDraw };
export type TextItem = Base & { type: "text"; x: number; y: number; text: string; size: number; bold: boolean; anchor: "start" | "middle" | "end"; angle: number; box: Rect; template: string };
export type GridItem = Base & { type: "grid"; g: GridDraw };
export type GroupItem = Base & { type: "group"; box: Rect | undefined };
export type Item = ShapeItem | TextItem | GridItem | GroupItem;
export interface HandleItem extends Base {
  x: number;
  y: number;
  children: Item[];
  /** With around: the circle's centre and radius in px. */
  around: { x: number; y: number; r: number } | undefined;
}

export interface Scene {
  items: Item[];
  handles: HandleItem[];
}

/** Anything that can sit in a group: every kind but handles and grids. */
type Drawable = Exclude<ShapeIn | ChildShape, { kind: "handle" } | { kind: "grid" } | { kind: "section" }>;

export interface SceneInput {
  shapes: ShapeIn[];
  m: Mat;
  focus: ReadonlySet<string>;
  /** A path's points in the drawing's units, and whether it's mid-morph (then they're a dense polyline). */
  points: (key: string, s: Extract<ChildShape, { kind: "path" }>) => { points: XY[]; morphing: boolean };
  measure: (text: string, size: number, bold: boolean) => number;
  /** An icon's size when it doesn't give one, in the drawing's units. */
  iconSize?: number;
}

export const TEXT_SIZE = { small: 12, normal: 13, large: 16 } as const;

const ROOT: Style = { tone: "ink", hue: undefined, heat: undefined, rgb: undefined, fill: "soft", line: "solid", weight: "normal", opacity: 1, focus: false };
const clamp01 = (n: number | undefined) => (n === undefined || !Number.isFinite(n) ? 1 : Math.max(0, Math.min(1, n)));

/** Where a handle is in the drawing's units: x, y, or on its circle. */
export function handleAt(h: HandleShape): XY {
  if (h.around) {
    const t = ((h.angle ?? 0) * Math.PI) / 180;
    return { x: h.around[0] + (h.r ?? 0) * Math.cos(t), y: h.around[1] + (h.r ?? 0) * Math.sin(t) };
  }
  return { x: h.x ?? 0, y: h.y ?? 0 };
}

export function buildScene(input: SceneInput): Scene {
  let order = 0;
  const items: Item[] = [];
  const handles: HandleItem[] = [];

  const styleOf = (s: Exclude<ShapeIn | ChildShape, { kind: "section" }>, parent: Style, closed: boolean): Style => ({
    tone: s.tone ?? parent.tone,
    // A group's heat or hue colours its parts, unless a part says its own colour.
    hue: s.hue ?? (s.tone || finite(s.heat) !== undefined ? undefined : parent.hue),
    heat: finite(s.heat) ?? (s.tone || s.hue ? undefined : parent.heat),
    rgb: s.rgb ?? (s.tone || s.hue || finite(s.heat) !== undefined ? undefined : parent.rgb),
    fill: ("fill" in s ? s.fill : undefined) ?? (closed ? "soft" : "none"),
    line: ("line" in s ? s.line : undefined) ?? "solid",
    weight: s.weight ?? "normal",
    opacity: parent.opacity * clamp01(s.opacity),
    focus: parent.focus || (s.id !== undefined && input.focus.has(s.id)),
  });

  const leaf = (s: Drawable, key: string, m: Mat, parent: Style, out: Item[]): Rect | undefined => {
    const base = { key, id: s.id, label: s.label, order: order++ };
    if (s.kind === "group") {
      const style = styleOf(s, parent, true);
      const k = mul(m, mul(translate(s.x ?? 0, s.y ?? 0), mul(rotation(s.rotate ?? 0), scaling(s.scale ?? 1))));
      const boxes = s.children.map((c, i) => leaf(c, keyOf(`${key}.children`, c, i), k, style, out)).filter((b): b is Rect => !!b);
      const box = boxes.length ? { l: Math.min(...boxes.map((b) => b.l)), t: Math.min(...boxes.map((b) => b.t)), r: Math.max(...boxes.map((b) => b.r)), b: Math.max(...boxes.map((b) => b.b)) } : undefined;
      if (s.label) out.push({ ...base, type: "group", style, box });
      return box;
    }
    if (s.kind === "icon") {
      const it = iconItem(s, m, styleOf(s, parent, false), input.iconSize ?? 12);
      out.push({ ...base, ...it });
      return it.o.d ? it.o.box : undefined;
    }
    if (s.kind === "text") {
      const t = textItem(s, m, styleOf(s, parent, false), input.measure);
      out.push({ ...base, ...t });
      return t.box;
    }
    const closed = s.kind === "rect" || (s.kind === "circle" && (!s.sweep || s.fill !== "none" || s.inner !== undefined)) || (s.kind === "path" && Boolean(s.closed));
    const style = styleOf(s, parent, closed);
    let o: Outlined = NONE;
    if (s.kind === "rect") o = rectOutline(s, m);
    else if (s.kind === "circle") o = circleOutline(s, m, style.fill);
    else if (s.kind === "line") o = lineOutline(s, m, "none");
    else if (s.kind === "arrow") o = lineOutline(s, m, "end");
    else if (s.kind === "path") {
      const { points, morphing } = input.points(key, s);
      // A path's own turn is about the middle of its points.
      const mid = points.length ? points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 }) : { x: 0, y: 0 };
      const k = s.rotate ? mul(m, mul(translate(mid.x, mid.y), mul(rotation(s.rotate), translate(-mid.x, -mid.y)))) : m;
      const px = points.map((p) => apply(k, p.x, p.y));
      o = morphing ? morphOutline(px, Boolean(s.closed)) : pathOutline(s, px, style.weight);
    }
    out.push({ ...base, type: "shape", kind: s.kind, style, o });
    return o.d ? o.box : undefined;
  };

  input.shapes.forEach((s, i) => {
    const key = keyOf("shapes", s, i);
    if (s.kind === "grid") {
      const style = styleOf(s, ROOT, false);
      items.push({ key, id: s.id, label: s.label, order: order++, type: "grid", style, g: drawGrid(s, input.m, style) });
    } else if (s.kind === "handle") {
      const style = { ...styleOf(s, ROOT, true), tone: s.tone ?? "accent" };
      const at = handleAt(s);
      const p = apply(input.m, at.x, at.y);
      const children: Item[] = [];
      const k = mul(input.m, translate(at.x, at.y));
      (s.children ?? []).forEach((c, j) => leaf(c, keyOf(`${key}.children`, c, j), k, { ...style, tone: s.tone ?? "ink", hue: s.hue }, children));
      const centre = s.around ? apply(input.m, s.around[0], s.around[1]) : undefined;
      handles.push({ key, id: s.id, label: s.label, order: order++, style, x: p.x, y: p.y, children, around: centre && { ...centre, r: Math.abs(s.r ?? 0) * Math.sqrt(Math.abs(input.m[0] * input.m[3])) } });
    } else if (s.kind === "section") leaf(expandSection(s, flipped(input.m), { scale: scaleOf(input.m), measure: input.measure }), key, input.m, ROOT, items);
    else leaf(s, key, input.m, ROOT, items);
  });
  return { items, handles };
}

/** An icon's place on screen; its outline is its square, which labels and other words keep clear of. */
function iconItem(s: IconShape, m: Mat, style: Style, fallback: number) {
  const size = Math.abs(s.size ?? fallback) * scaleOf(m);
  const p = apply(m, s.x, s.y);
  const angle = angleOf(m) + (s.rotate ?? 0) * (flipped(m) ? -1 : 1);
  if (!ok(size, p.x, p.y) || size < 1) return { type: "shape" as const, kind: "icon" as const, style, o: NONE };
  const h = size / 2;
  const box = { l: p.x - h, t: p.y - h, r: p.x + h, b: p.y + h };
  const corners: XY[] = [{ x: box.l, y: box.t }, { x: box.r, y: box.t }, { x: box.r, y: box.b }, { x: box.l, y: box.b }];
  // Labels go beside it, never on the drawing: an open outline has no "inside".
  const o: Outlined = { d: `M${box.l},${box.t}H${box.r}V${box.b}H${box.l}Z`, heads: [], box, trace: [[...corners, corners[0]!]], closed: false, small: false };
  return { type: "shape" as const, kind: "icon" as const, style, o, icon: { name: s.name, x: p.x, y: p.y, size, angle } };
}

const ok = (...ns: number[]) => ns.every(Number.isFinite);
const finite = (n: number | undefined) => (n !== undefined && Number.isFinite(n) ? n : undefined);

function textItem(s: TextShape, m: Mat, style: Style, measure: SceneInput["measure"]) {
  const size = TEXT_SIZE[s.size ?? "normal"];
  const bold = s.size === "large";
  // A text quoting a value that has none right now reads "—", never blank.
  const value = s.value !== undefined && Number.isFinite(s.value) ? fmt(s.value, s.digits ?? 0) : "—";
  const text = s.text.replace("{}", value);
  const p = apply(m, s.x, s.y);
  const anchor = s.align ?? "middle";
  const w = measure(text, size, bold);
  const h = size * 1.25;
  const l = anchor === "start" ? p.x : anchor === "end" ? p.x - w : p.x - w / 2;
  // Words never mirror: only the turn carries over, in the direction it shows on screen.
  const angle = angleOf(m) + (s.rotate ?? 0) * (flipped(m) ? -1 : 1);
  return { type: "text" as const, x: p.x, y: p.y, text, size, bold, anchor, angle, box: { l, t: p.y - h / 2, r: l + w, b: p.y + h / 2 }, style, template: s.text };
}
