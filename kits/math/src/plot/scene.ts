import { fadeIn, reducedMotion } from "@explore/kit-core";
import JXG from "jsxgraph";
import { categoriesRoom, createFrame, numbersRoom, TITLE_ROOM, X_TITLE_ROOM } from "../shared/jsx/frame.ts";
import { AXIS_MARGIN, Scene, type Range } from "../shared/jsx/scene.ts";
import { drawAreas } from "./areas.ts";
import { drawCurves, drawPoints } from "./draw.ts";
import { drawData, drawEnds, drawNotes } from "./marks.ts";
import { above, bindCurves, bindFunctions, coincide, limitToDomains, type Fn1, type Fn2 } from "./math.ts";
import { between, easeOut, MORPH_MS, movedCurves } from "./morph.ts";
import { drawPaths } from "./paths.ts";
import { drawingPart } from "../shared/jsx/parts.ts";
import { Trail } from "./trails.ts";
import type { PlotDisplay, PlotState } from "./spec.ts";

export interface PlotModel {
  state: PlotState;
  display: PlotDisplay;
}

export interface PlotEvents {
  /** A point is being dragged (x on its curve, or x/y when free). */
  drag(id: string, x: number, y: number): void;
  /** The learner let go of a point. */
  release(id: string): void;
}

/** A function plot drawn by JSXGraph: adaptive sampling, asymptotes, points that slide along curves. */
export class PlotScene extends Scene<PlotModel> {
  private fns: Fn1[] = [];
  /** The curves as drawn: `fns`, except a curve still moving to its new formula. */
  private drawnFns: Fn1[] = [];
  /** Curves moving from an old formula, by index, and how far along they are (0 → 1). */
  private moving = new Map<number, Fn1>();
  private progress = 1;
  private frame: number | undefined;
  private pieces: Fn1[] = [];
  private paths: Fn2[] = [];
  private trails = new Map<string, Trail>();
  private points = new Map<string, JXG.Point>();
  /** Shading and data dots, faded in after the curves. */
  private fills: Element[] = [];
  private dragging: string | undefined;
  private current!: PlotModel;

  constructor(el: HTMLElement, private readonly events: PlotEvents, delay: number) {
    super(el, delay);
  }

  override sync(model: PlotModel): void {
    const before = this.current?.state.functions;
    const beforeFns = this.drawnFns;
    this.current = model;
    this.fns = bindFunctions(model.state);
    // A curve whose formula changed moves there; what's new comes in once it lands.
    if (before && this.board && !reducedMotion() && before.map((f) => f.expr).join() !== model.state.functions.map((f) => f.expr).join()) {
      this.startMoving(movedCurves(before, beforeFns, model.state.functions));
    }
    this.drawnFns = this.moving.size ? this.fns.map((f, i) => (this.moving.has(i) ? between(this.moving.get(i)!, f, () => this.progress) : f)) : this.fns;
    this.equalAxes = model.display.equalAxes;
    this.pieces = limitToDomains(model.state, this.fns);
    this.paths = bindCurves(model.state);
    // Room outside the plot for the axes' names, so nothing drawn inside can run over them.
    const titled = model.display.axes;
    this.margin = {
      ...AXIS_MARGIN,
      left: model.state.yCategories ? categoriesRoom(model.state.yCategories, AXIS_MARGIN.left) : model.display.axisNumbers === false ? AXIS_MARGIN.left : numbersRoom(model.state.yRange, AXIS_MARGIN.left),
      top: AXIS_MARGIN.top + (titled && model.state.yLabel ? TITLE_ROOM : 0),
      bottom: AXIS_MARGIN.bottom + (titled && model.state.xLabel ? X_TITLE_ROOM : 0),
    };
    super.sync(model);
  }

  protected shapeOf({ state, display }: PlotModel): string {
    // What moves with live values (guide and segment positions, domain ends, area spans and
    // counts, curve ranges, data, notes' spots) is left out: only what's drawn is part of the shape.
    const functions = state.functions.map((f) => [f.expr, f.label, f.tone, f.dashed, !!f.domain, f.ends]);
    const points = state.points.map((p) => [p.id, p.on, p.draggable, p.label, p.tone, p.trace]);
    const guides = state.guides.map((g) => [g.x !== undefined, g.label]);
    const segments = state.segments.map((s) => [s.style, s.tone]);
    const areas = state.areas.map((a) => [a.fn, a.between, a.side, a.from === undefined, a.to === undefined, a.rects === undefined, a.rule, a.tone, a.label, a.showValue]);
    const curves = state.curves.map((c) => [c.x, c.y, c.r, c.tone, c.dashed, c.label]);
    const data = state.data.map((d) => [d.points.length, d.tone, d.label]);
    const notes = state.notes.map((n) => [n.text, n.tone]);
    return JSON.stringify([functions, points, state.tangents, guides, segments, areas, curves, data, notes, state.xRange, state.yRange, state.xLabel, state.yLabel, state.xCategories, state.yCategories, display]);
  }

  protected ranges({ state }: PlotModel): { x: Range; y: Range } {
    return { x: state.xRange, y: state.yRange };
  }

  protected draw(board: JXG.Board, { state, display }: PlotModel): SVGElement[] {
    const now = () => this.current.state;
    const { grid, axes } = createFrame(board, this.palette, display, this.ranges({ state, display }), this.labels, { x: state.xLabel, y: state.yLabel }, { x: state.xCategories, y: state.yCategories });
    drawingPart(board, undefined);
    const areas = drawAreas(board, this.palette, state, display, now, () => this.pieces, this.labels);
    const graphs = drawCurves(board, this.palette, state, display, now, () => this.drawnFns, () => this.pieces, this.labels);
    const paths = drawPaths(board, this.palette, state, display, now, () => this.paths, this.labels);
    const data = drawData(board, this.palette, state, display, now, this.labels);
    drawEnds(board, this.palette, state, now, () => this.drawnFns, this.labels);
    const drawn = drawPoints(board, this.palette, state, now, graphs, () => this.drawnFns, this.labels);
    drawNotes(board, this.palette, state, now, this.labels);
    drawingPart(board, undefined);
    this.points = drawn.points;
    this.trails = new Map();
    for (const pt of state.points) {
      const point = this.points.get(pt.id);
      if (pt.trace && point) this.trails.set(pt.id, new Trail(board, this.palette, point.visProp.fillcolor as string, point));
    }
    const trails = [...this.trails.values()].flatMap((t) => t.pieces);
    for (const line of [...grid, ...areas, ...graphs, ...paths, ...trails, ...drawn.lines]) this.clipToRanges(line);
    for (const axis of axes) this.clipToFrame(axis);
    for (const [id, point] of this.points) {
      point.on("drag", () => {
        this.dragging = id;
        this.trails.get(id)?.record();
        this.events.drag(id, point.X(), point.Y());
      });
      point.on("up", () => {
        this.dragging = undefined;
        this.events.release(id);
      });
    }
    this.fills = [...areas, ...data].map((el) => el.rendNode as unknown as Element);
    // Curves are known by their formulas, so one that stays isn't drawn again on a rebuild.
    state.functions.forEach((f, i) => graphs[i] && this.identify(graphs[i], `${f.expr}|${f.domain ?? ""}`));
    state.curves.forEach((c, i) => paths[i] && this.identify(paths[i], `${c.x}|${c.y}|${c.r}`));
    // A moving curve is already on screen: it slides rather than drawing in.
    for (const i of this.moving.keys()) if (graphs[i]) this.hold(graphs[i].rendNode as unknown as Element);
    // A curve lying exactly under another (a dashed "before" not yet moved) takes no turn drawing in: nothing would show.
    const under = (i: number) => above(state.functions, i).some((j) => coincide(this.pieces[i]!, this.pieces[j]!, state.xRange, state.yRange, 2 / board.unitY));
    return [...graphs.filter((_, i) => !under(i)), ...paths].map((g) => g.rendNode as unknown as SVGElement);
  }

  /** On a first build, fills and dots come in softly once the curves they belong to have drawn in. */
  protected override drawnIn(): void {
    for (const el of this.fills) fadeIn(el, { delay: this.entered, duration: 500 });
  }

  private startMoving(moves: Map<number, Fn1>): void {
    this.moving = moves;
    this.lead = moves.size ? MORPH_MS : 0;
    if (!moves.size) return;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    const start = performance.now();
    this.progress = 0;
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / MORPH_MS);
      this.progress = easeOut(t);
      if (t >= 1) {
        this.frame = undefined;
        this.moving = new Map();
        this.lead = 0;
        this.drawnFns = this.fns;
      } else this.frame = requestAnimationFrame(tick);
      if (this.board) {
        this.update(this.current);
        this.board.update();
      }
      if (t >= 1) this.atRest();
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Points follow the description unless the learner is holding one. */
  protected update({ state }: PlotModel): void {
    for (const pt of state.points) {
      const point = this.points.get(pt.id);
      if (!point || pt.id === this.dragging) continue;
      const y = pt.on !== undefined ? this.drawnFns[pt.on]!(pt.x) : (pt.y ?? 0);
      if (Math.abs(point.X() - pt.x) > 1e-9 || Math.abs(point.Y() - y) > 1e-9) point.setPositionDirectly(JXG.COORDS_BY_USER, [pt.x, y]);
    }
    for (const trail of this.trails.values()) trail.record();
  }
}
