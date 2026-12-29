import JXG from "jsxgraph";
import { Scene, type Range } from "../shared/jsx/scene.ts";
import { drawIntervals, drawJumps, drawLine, drawMarkers } from "./draw.ts";
import type { NumberlineDisplay, NumberlineState } from "./spec.ts";

export interface NumberlineModel {
  state: NumberlineState;
  display: NumberlineDisplay;
}

export interface NumberlineEvents {
  drag(id: string, value: number): void;
  release(id: string): void;
}

/** A number line drawn by JSXGraph: markers that slide along it, intervals and jumps. */
export class NumberlineScene extends Scene<NumberlineModel> {
  private markers = new Map<string, JXG.Point>();
  private dragging: string | undefined;

  constructor(el: HTMLElement, private readonly events: NumberlineEvents, delay: number) {
    super(el, delay);
    this.margin = { left: 22, right: 22, top: 8, bottom: 8 };
  }

  protected shapeOf({ state, display }: NumberlineModel): string {
    const { markers, ...rest } = state;
    return JSON.stringify([markers.map((m) => [m.id, m.label, m.draggable]), rest, display]);
  }

  /** The line sits a little below the middle, leaving room above for jumps and labels. */
  protected ranges({ state }: NumberlineModel): { x: Range; y: Range } {
    return { x: state.range, y: [-1, 1.4] };
  }

  protected draw(board: JXG.Board, { state, display }: NumberlineModel): SVGElement[] {
    const line = drawLine(board, this.palette, state, display, this.labels);
    drawIntervals(board, this.palette, state, this.labels);
    const jumps = drawJumps(board, this.palette, state, this.labels);
    this.markers = drawMarkers(board, this.palette, state, line, this.labels);
    for (const [id, point] of this.markers) {
      point.on("drag", () => {
        this.dragging = id;
        this.events.drag(id, point.X());
      });
      point.on("up", () => {
        this.dragging = undefined;
        // Names keep their spots while a marker moves; once it's let go they find clear ones again.
        this.resettle();
        this.events.release(id);
      });
    }
    return [line.rendNode as unknown as SVGElement, ...jumps];
  }

  protected update({ state }: NumberlineModel): void {
    for (const m of state.markers) {
      const point = this.markers.get(m.id);
      if (!point || m.id === this.dragging) continue;
      if (Math.abs(point.X() - m.value) > 1e-9) point.setPositionDirectly(JXG.COORDS_BY_USER, [m.value, 0]);
    }
  }
}
