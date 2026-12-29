import JXG from "jsxgraph";
import { createFrame } from "../shared/jsx/frame.ts";
import { AXIS_MARGIN, PLAIN_MARGIN, Scene, type Range } from "../shared/jsx/scene.ts";
import { drawAngles, drawPoints, drawShapes } from "./draw.ts";
import type { GeometryDisplay, GeometryState } from "./spec.ts";

export interface GeometryModel {
  state: GeometryState;
  display: GeometryDisplay;
}

export interface GeometryEvents {
  drag(id: string, x: number, y: number): void;
  release(id: string): void;
}

/** A geometry canvas drawn by JSXGraph: true proportions, snapping, angles that stay correct while you drag. */
export class GeometryScene extends Scene<GeometryModel> {
  private points = new Map<string, JXG.Point>();
  private dragging: string | undefined;

  constructor(el: HTMLElement, private readonly events: GeometryEvents, delay: number, axisNumbers: boolean) {
    super(el, delay);
    this.equalAxes = true;
    this.margin = axisNumbers ? AXIS_MARGIN : PLAIN_MARGIN;
  }

  protected shapeOf({ state, display }: GeometryModel): string {
    const { points, ...rest } = state;
    return JSON.stringify([points.map((p) => [p.id, p.draggable, p.label]), rest, display]);
  }

  protected ranges({ state }: GeometryModel): { x: Range; y: Range } {
    return { x: state.xRange, y: state.yRange };
  }

  protected draw(board: JXG.Board, { state, display }: GeometryModel): SVGElement[] {
    if (display.grid || display.axes) createFrame(board, this.palette, display, this.ranges({ state, display }), this.labels);
    this.points = drawPoints(board, this.palette, state, display, this.labels);
    const strokes = drawShapes(board, this.palette, state, this.points, this.labels);
    drawAngles(board, this.palette, state, this.points, this.labels);
    for (const [id, point] of this.points) {
      point.on("drag", () => {
        this.dragging = id;
        this.events.drag(id, point.X(), point.Y());
      });
      point.on("up", () => {
        this.dragging = undefined;
        this.events.release(id);
      });
    }
    return strokes;
  }

  protected update({ state }: GeometryModel): void {
    for (const pt of state.points) {
      const point = this.points.get(pt.id);
      if (!point || pt.id === this.dragging) continue;
      if (Math.abs(point.X() - pt.x) > 1e-9 || Math.abs(point.Y() - pt.y) > 1e-9) point.setPositionDirectly(JXG.COORDS_BY_USER, [pt.x, pt.y]);
    }
  }
}
