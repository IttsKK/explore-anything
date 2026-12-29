import type JXG from "jsxgraph";
import type { Palette } from "../shared/jsx/palette.ts";
import { quiet } from "../shared/jsx/scene.ts";
import type { XY } from "../shared/jsx/place.ts";

/** The most positions a trail keeps; the oldest go first. */
const CAP = 1500;
/** Positions closer than this (pixels) to the last one add nothing. */
const STEP = 1.5;
/** A jump further than this (pixels), e.g. an animation looping back, starts a new stretch rather than a line across. */
const JUMP = 90;
/** Older to newer: the trail fades out behind the point. */
const FADES = [0.14, 0.26, 0.4, 0.58];

/**
 * Where a point has been as live values moved it, drawn behind it as a thin
 * line that fades with age. A rebuild starts it afresh.
 */
export class Trail {
  readonly pieces: JXG.Curve[] = [];
  private at: XY[] = [];
  private last: XY | undefined;

  constructor(
    private readonly board: JXG.Board,
    p: Palette,
    color: string,
    private readonly point: JXG.Point,
  ) {
    FADES.forEach((opacity, k) => {
      const piece = board.create("curve", [[], []], { ...quiet, fixed: true, layer: 4, strokeColor: color, strokeOpacity: opacity, strokeWidth: p.stroke2, lineCap: "butt", lineJoin: "round" }) as JXG.Curve;
      const trail = this.at;
      piece.updateDataArray = function () {
        // Each piece is a quarter of the trail, sharing one position with the next so they join;
        // square ends, so the joins don't double up into brighter ticks.
        const n = trail.length;
        const from = Math.floor((n * k) / FADES.length);
        const to = Math.min(n, Math.floor((n * (k + 1)) / FADES.length) + 1);
        const part = trail.slice(from, to);
        this.dataX = part.map((q) => q.x);
        this.dataY = part.map((q) => q.y);
      };
      this.pieces.push(piece);
    });
    this.record();
  }

  /** Adds the point's position now, if it has moved far enough to show. */
  record(): void {
    const x = this.point.X();
    const y = this.point.Y();
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const last = this.last;
    if (last) {
      const d = Math.hypot((x - last.x) * this.board.unitX, (y - last.y) * this.board.unitY);
      if (d < STEP) return;
      if (d > JUMP) this.at.push({ x: Number.NaN, y: Number.NaN });
    }
    this.at.push((this.last = { x, y }));
    if (this.at.length > CAP) this.at.splice(0, this.at.length - CAP);
  }
}
