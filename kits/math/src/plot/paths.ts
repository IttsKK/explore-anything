import type JXG from "jsxgraph";
import { drawingPart } from "../shared/jsx/parts.ts";
import type { Candidate, Labels } from "../shared/jsx/labels.ts";
import { toneColor, type Palette } from "../shared/jsx/palette.ts";
import { besideLine, type XY } from "../shared/jsx/place.ts";
import { label, quiet } from "../shared/jsx/scene.ts";
import type { Fn2 } from "./math.ts";
import type { PlotDisplay, PlotState } from "./spec.ts";
import { isMath } from "../shared/jsx/words.ts";

const SAMPLES = 240;
const PRIORITY = 2;

interface Sample extends XY {
  t: number;
}

/**
 * Parametric and polar curves, traced by JSXGraph's adaptive plotter. Their t
 * range is read from `now()`, so a live end draws the curve out as it grows.
 */
export function drawPaths(board: JXG.Board, p: Palette, state: PlotState, display: PlotDisplay, now: () => PlotState, paths: () => Fn2[], labels: Labels): JXG.Curve[] {
  const [x0, x1] = state.xRange;
  const [y0, y1] = state.yRange;
  return state.curves.map((c, i) => {
    drawingPart(board, `curve${i}`);
    const fn = () => paths()[i]!;
    const range = () => now().curves[i]?.t ?? c.t;
    const color = toneColor(p, c.tone);
    const look = c.dashed ? { strokeWidth: p.stroke2, dash: 2, strokeOpacity: 0.45 } : { strokeWidth: p.stroke };
    const curve = board.create("curve", [(t: number) => fn().x(t), (t: number) => fn().y(t), () => range()[0], () => range()[1]], { ...quiet, fixed: true, strokeColor: color, lineCap: "round", lineJoin: "round", ...look }) as JXG.Curve;

    // Samples along the drawn stretch, worked out once per change of curve or range rather than per label spot.
    let cache: { key: unknown[]; all: Sample[] } | undefined;
    const samples = (): Sample[] => {
      const [t0, t1] = range();
      const key = [paths(), t0, t1];
      if (!cache || cache.key.some((k, j) => k !== key[j])) {
        const all = Array.from({ length: SAMPLES + 1 }, (_, k) => {
          const t = t0 + ((t1 - t0) * k) / SAMPLES;
          return { t, x: fn().x(t), y: fn().y(t) };
        });
        cache = { key, all };
      }
      return cache.all;
    };
    // Dashed ones too: a reference circle or path is drawn to be seen, not written over.
    labels.polyline(() => samples().map((s) => ({ x: s.x, y: s.y })));
    if (display.labels && c.label) {
      const visible = () => samples().filter((s) => s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1);
      // Spots along the visible stretch, late in t first (where the curve was drawn to), just beside it.
      const spots: Candidate[] = [0.85, 0.95, 0.7, 0.55, 0.4, 0.25, 0.1].flatMap((f) => {
        const at = (): Sample => {
          const v = visible();
          return v[Math.min(v.length - 1, Math.round(f * (v.length - 1)))] ?? { t: 0, x: Number.NaN, y: Number.NaN };
        };
        const normal = (): XY => {
          const { t } = at();
          const h = Math.abs(range()[1] - range()[0]) * 1e-4 || 1e-4;
          const dx = (fn().x(t + h) - fn().x(t - h)) * board.unitX;
          const dy = (fn().y(t + h) - fn().y(t - h)) * board.unitY;
          const len = Math.hypot(dx, dy) || 1;
          const n = { x: -dy / len, y: dx / len };
          return n.y < 0 ? { x: -n.x, y: -n.y } : n;
        };
        const flip = () => ({ x: -normal().x, y: -normal().y });
        // Italic math overhangs its measured box a little, so a touch more room than a function's label.
        return [6, 16].flatMap((gap) => [(size) => besideLine(board, at, normal, gap, size), (size) => besideLine(board, at, flip, gap, size)] as Candidate[]);
      });
      const math = isMath(c.label);
      labels.text(spots, c.label, label(math ? "exa-math" : "exa-name", color, math ? 17 : 14), PRIORITY);
    }
    return curve;
  });
}
