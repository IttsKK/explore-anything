import JXG from "jsxgraph";
import { createFrame } from "../shared/jsx/frame.ts";
import { AXIS_MARGIN, PLAIN_MARGIN, Scene, type Range } from "../shared/jsx/scene.ts";
import { drawMatrix, drawSum, drawVectors, type Basis } from "./draw.ts";
import type { VectorsDisplay, VectorsState } from "./spec.ts";

export interface VectorsModel {
  state: VectorsState;
  display: VectorsDisplay;
}

export interface VectorsEvents {
  /** A vector's tip moved to (x, y). */
  drag(id: string, x: number, y: number): void;
  release(id: string): void;
  /** A basis vector's tip moved: î is the matrix's first column, ĵ its second. */
  basis(which: "i" | "j", x: number, y: number): void;
  basisRelease(): void;
}

const near = (point: JXG.Point, x: number, y: number) => Math.abs(point.X() - x) < 1e-9 && Math.abs(point.Y() - y) < 1e-9;

/** Vectors on a plane drawn by JSXGraph: draggable tips, the sum tip to tail, a matrix carrying the grid along. */
export class VectorsScene extends Scene<VectorsModel> {
  private tips = new Map<string, JXG.Point>();
  private basis: Basis | undefined;
  private dragging: string | undefined;

  constructor(el: HTMLElement, private readonly events: VectorsEvents, delay: number, axisNumbers: boolean) {
    super(el, delay);
    this.equalAxes = true;
    this.margin = axisNumbers ? AXIS_MARGIN : PLAIN_MARGIN;
  }

  protected shapeOf({ state, display }: VectorsModel): string {
    const { vectors, matrix, ...rest } = state;
    return JSON.stringify([vectors.map((v) => [v.id, v.from, v.draggable, v.label, v.tone]), !!matrix, matrix?.draggable, rest, display]);
  }

  protected ranges({ state }: VectorsModel): { x: Range; y: Range } {
    return { x: state.xRange, y: state.yRange };
  }

  protected draw(board: JXG.Board, { state, display }: VectorsModel): SVGElement[] {
    if (display.grid || display.axes) createFrame(board, this.palette, display, this.ranges({ state, display }), this.labels);
    const strokes: SVGElement[] = [];
    this.basis = undefined;
    if (state.matrix) {
      this.basis = drawMatrix(board, this.palette, state, display, this.labels);
      strokes.push(...this.basis.strokes);
      this.follow(this.basis.i, "î", () => this.events.basis("i", this.basis!.i.X(), this.basis!.i.Y()), () => this.events.basisRelease());
      this.follow(this.basis.j, "ĵ", () => this.events.basis("j", this.basis!.j.X(), this.basis!.j.Y()), () => this.events.basisRelease());
    }
    const drawn = drawVectors(board, this.palette, state, display, this.labels);
    this.tips = drawn.tips;
    if (state.showSum && state.vectors.length > 1) strokes.push(...drawSum(board, this.palette, state, display, this.tips, this.labels));
    strokes.push(...drawn.strokes);
    for (const [id, point] of this.tips) {
      this.follow(point, id, () => this.events.drag(id, point.X(), point.Y()), () => this.events.release(id));
    }
    return strokes;
  }

  private follow(point: JXG.Point, key: string, drag: () => void, release: () => void): void {
    point.on("drag", () => {
      this.dragging = key;
      drag();
    });
    point.on("up", () => {
      if (this.dragging !== key) return;
      this.dragging = undefined;
      release();
    });
  }

  protected update({ state }: VectorsModel): void {
    for (const v of state.vectors) {
      const point = this.tips.get(v.id);
      const [fx, fy] = v.from ?? [0, 0];
      if (point && v.id !== this.dragging && !near(point, fx + v.x, fy + v.y)) point.setPositionDirectly(JXG.COORDS_BY_USER, [fx + v.x, fy + v.y]);
    }
    const m = state.matrix;
    if (m && this.basis) {
      if (this.dragging !== "î" && !near(this.basis.i, m.a, m.c)) this.basis.i.setPositionDirectly(JXG.COORDS_BY_USER, [m.a, m.c]);
      if (this.dragging !== "ĵ" && !near(this.basis.j, m.b, m.d)) this.basis.j.setPositionDirectly(JXG.COORDS_BY_USER, [m.b, m.d]);
    }
  }
}
