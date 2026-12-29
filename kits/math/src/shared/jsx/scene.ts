import { plainText } from "./plain.ts";
import { BoardClip } from "./clip.ts";
import { enterInOrder } from "./enter.ts";
import { drawingPart, tagParts } from "./parts.ts";
import JXG from "jsxgraph";
import { Labels } from "./labels.ts";
import { readPalette, type Palette } from "./palette.ts";

/**
 * JSXGraph draws with inline styles; we pass our own. A dragged point takes a mouse 10 px past its edge (4 left it ~20 px across): style.md, "Tap targets".
 * Text never eases its colour: JSXGraph sets a new label's colour a moment after drawing it, under
 * a CSS transition, so on every rebuild muted text (axis numbers) flashed ink and faded back.
 */
Object.assign(JXG.Options.text, { cssDefaultStyle: "", highlightCssDefaultStyle: "", transitionDuration: 0 });
Object.assign(JXG.Options.label, { transitionDuration: 0 });
/** JSXGraph thins a curve's points until a gentle one is a few straight pieces with corners you can see; keep them all. */
Object.assign((JXG.Options as unknown as Record<string, object>).functiongraph!, { RDPsmoothing: false });
Object.assign(JXG.Options.precision, { mouse: 10, pen: 10 });

export type Range = [number, number];

/** How long values must be still before labels check they're clear (ms); while they move, how often they check. */
const REST_MS = 250;
const LIVE_MS = 160;

/** Room around the ranges, in pixels, so axis numbers and edge labels are never clipped. */
export interface Margin {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const AXIS_MARGIN: Margin = { left: 30, right: 12, top: 12, bottom: 24 };
export const PLAIN_MARGIN: Margin = { left: 14, right: 14, top: 14, bottom: 14 };

/**
 * One JSXGraph board behind a kit component. The component's description (its
 * state) stays the source of truth: the board is rebuilt only when the shape of
 * what's drawn changes, and otherwise just moved to match. Subclasses say what
 * to draw; this handles the board's life: theme, size, draw-in and teardown.
 */
export abstract class Scene<M> {
  protected board: JXG.Board | undefined;
  protected palette!: Palette;
  /** Places this board's labels clear of everything else; drawing code registers with it. */
  protected labels!: Labels;
  private shape = "";
  /**
   * Where every label this scene has drawn last sat, by its text. A label that leaves on one
   * rebuild and returns on a later one (a market's "shortage" note as the price crosses the
   * equilibrium and back) comes back to the same spot, not wherever a fresh placement lands.
   */
  private spots = new Map<string, number>();
  private clipping: BoardClip | undefined;
  private rest: ReturnType<typeof setTimeout> | undefined;
  private settled = 0;
  /** On a rebuild, what the board drew before it: anything drawn the same again is already on screen. */
  private before: Set<string> | undefined;
  /** Elements that animate themselves on a rebuild (a curve sliding to its new place), so aren't drawn in. */
  private held = new Set<Element>();
  /** On a rebuild, how long to wait before what's new comes in (while something moves into place). */
  protected lead = 0;
  /** On a first build, when the last curve has drawn in: what comes after waits for it. */
  protected entered = 0;

  constructor(
    protected readonly el: HTMLElement,
    /** How long to wait before drawing in (ms); below 0, draw at once (e.g. a theme change). */
    protected delay = 0,
  ) {}

  /** What, if it changes, needs a rebuild (everything except values that just move). */
  protected abstract shapeOf(model: M): string;
  /** The x and y ranges to show. */
  protected abstract ranges(model: M): { x: Range; y: Range };
  /** Draws everything; returns strokes to draw in. */
  protected abstract draw(board: JXG.Board, model: M): SVGElement[];
  /** Moves what's drawn to match the model without rebuilding. */
  protected abstract update(model: M): void;
  /** Equal units on both axes (geometry, vectors) or independent (graphs). */
  protected equalAxes = false;
  protected margin: Margin = AXIS_MARGIN;

  sync(model: M): void {
    const shape = this.shapeOf(model);
    if (!this.board || shape !== this.shape) {
      this.shape = shape;
      this.build(model);
      this.atRest();
      return;
    }
    this.update(model);
    this.board.update();
    // While values move, a label something runs into glides clear now, not only once they rest.
    if (performance.now() - this.settled > LIVE_MS) this.settle(true, true);
    this.atRest();
  }

  private settle(glide: boolean, moving = false): void {
    this.settled = performance.now();
    this.labels.settle(glide, moving);
  }
  /** Once values stop moving, any label something has run into finds a clear spot. */
  protected atRest(): void {
    clearTimeout(this.rest);
    const board = this.board;
    this.rest = setTimeout(() => {
      if (!board || this.board !== board) return;
      this.settle(true);
      board.update();
    }, REST_MS);
  }

  /** The theme changed: rebuild in the new colours, without drawing in again. */
  restyle(model: M): void {
    this.delay = -1;
    this.shape = "";
    this.sync(model);
  }

  resize(width: number, height: number, model: M): void {
    if (!this.board || width <= 0 || height <= 0) return;
    this.board.resizeContainer(width, height, true, true); // true: the box keeps following its frame (CSS), so it can grow back
    this.board.setBoundingBox(this.box(model, width, height), false);
    this.clipping?.place();
    // Labels keep their spots unless one now covers another, and glide clear of lines once the size rests.
    this.settle(false, true);
    this.board.update();
    // The new size may space the axes' numbers anew, drawing ones not measured yet.
    if (this.sizeTexts()) this.board.fullUpdate();
    this.atRest();
  }

  /**
   * Measures every text on the board now. JSXGraph measures a new HTML text in a timeout, so in the
   * frame it's drawn its size is unknown and a centred one sits off by half its size: on a rebuild
   * (a market's ceiling starting to bind mid-drag) every axis number jumped ~10 px for one frame.
   * Says whether any size changed, so the board should place them again (a full update: see build).
   */
  private sizeTexts(): boolean {
    let changed = false;
    // Texts on the board, and the labels elements make for themselves: an axis's numbers are its
    // ticks' labels, which JSXGraph makes directly, outside the board's list of objects.
    type Owner = JXG.GeometryElement & { label?: JXG.GeometryElement | null; labels?: (JXG.GeometryElement | null)[] };
    const texts = ((this.board?.objectsList ?? []) as Owner[]).flatMap((o) => [o, o.label, ...(o.labels ?? [])]);
    for (const obj of texts) {
      if (!obj || (obj.elType !== "text" && obj.elType !== "label")) continue;
      const node = obj.rendNode as unknown as HTMLElement | undefined;
      const text = obj as unknown as { size?: [number, number] };
      if (!node?.offsetWidth) continue;
      if (text.size?.[0] === node.offsetWidth && text.size[1] === node.offsetHeight) continue;
      text.size = [node.offsetWidth, node.offsetHeight];
      changed = true;
    }
    return changed;
  }

  /**
   * Keeps an element inside the model's ranges, so lines that run on (a curve
   * leaving the view, a tangent, a guide) stop at the plot's edge instead of
   * crossing the axis numbers in the margin.
   */
  protected clipToRanges(el: JXG.GeometryElement): void {
    this.clip(el, "ranges");
  }

  /**
   * Keeps an element within the ranges plus their margin: the axes, so with equal
   * units (where the view grows past the ranges) they stop just past the grid
   * instead of running on across the empty space.
   */
  protected clipToFrame(el: JXG.GeometryElement): void {
    this.clip(el, "frame");
  }

  private clip(el: JXG.GeometryElement, to: "ranges" | "frame"): void {
    this.clipping?.clip(el, to);
  }

  /** Lets any label something has run into find a clear spot, e.g. once a drag ends. */
  protected resettle(): void {
    if (!this.board) return;
    this.settle(true);
    this.board.update();
  }

  destroy(): void {
    clearTimeout(this.rest);
    this.labels?.stop();
    if (this.board) JXG.JSXGraph.freeBoard(this.board);
    this.board = undefined;
    this.clipping = undefined;
  }

  private build(model: M): void {
    // A rebuild (an answer added a curve, a band, a shading) keeps what was already there
    // on screen: only what's new draws in, so the visual changes rather than starts over.
    this.before = this.board && this.delay >= 0 ? new Set(this.identities().values()) : undefined;
    if (this.board) for (const [key, spot] of this.labels.choices()) this.spots.set(key, spot);
    const placed = this.board ? this.spots : undefined;
    if (this.before) this.delay = 0;
    this.destroy();
    this.palette = readPalette(this.el);
    const board = JXG.JSXGraph.initBoard(this.el, {
      boundingbox: this.box(model, this.el.clientWidth, this.el.clientHeight),
      // Equal units come from box() itself; JSXGraph's own keeping would crop a range.
      keepAspectRatio: false,
      axis: false,
      grid: false,
      showCopyright: false,
      showNavigation: false,
      // A fixed view: the AI chooses what's shown, so no panning or zooming away from it.
      pan: { enabled: false },
      zoom: { wheel: false, pinchHorizontal: false, pinchVertical: false },
      renderer: "svg",
      // Our resize() sizes it; JSXGraph's own would stretch the first box over the new size.
      resize: { enabled: false, throttle: 0 },
    });
    this.board = board;
    plainText(board);
    tagParts(board);
    this.clipping = new BoardClip(board, this.ranges(model));
    this.labels = new Labels(board);
    board.suspendUpdate();
    const strokes = this.draw(board, model);
    drawingPart(board, undefined);
    board.unsuspendUpdate();
    // Texts JSXGraph drew itself (the axes' numbers) are placed by their size: measured now, not a tick later.
    const sized = this.sizeTexts();
    // Labels are measured once drawn; now they can pick their spots, and again once the fonts are in.
    // On a rebuild they start where they were and settle as on any change of values: only a label
    // or point landing on one moves it now; lines are stepped clear of once values rest (sync's
    // atRest). A rebuild mid-drag (a ceiling starting to bind) otherwise had labels hop at once to
    // dodge where a line was that instant, then hop again when the drag stopped.
    if (placed) this.labels.seed(placed);
    this.settle(placed !== undefined, placed !== undefined);
    // A full update: only that places the axes' numbers again (ticks sit out a plain one).
    if (sized) board.fullUpdate();
    else board.update();
    void document.fonts?.ready.then(() => {
      if (this.board !== board) return;
      this.settle(true, placed !== undefined);
      board.update();
    });
    if (this.delay >= 0 && this.before) this.bringInWhatsNew(strokes);
    else if (this.delay >= 0) {
      this.entered = enterInOrder(this.board!, strokes, this.delay + 300);
      this.drawnIn();
    }
    this.before = undefined;
    this.held.clear();
  }

  /**
   * After a rebuild, only what wasn't on screen before comes in, once anything
   * moving has landed: new strokes draw in, new fills, marks and labels fade in.
   */
  private bringInWhatsNew(strokes: SVGElement[]): void {
    const ids = this.identities();
    const fresh = strokes.filter((s) => this.isNew(s) && !this.held.has(s));
    // Points are left out: a point that only moved is the same point.
    const isNew = (node: Element) => {
      const id = ids.get(node);
      return id !== undefined && !this.held.has(node) && !this.before!.has(id) && !id.startsWith("point|") && !id.startsWith("glider|");
    };
    enterInOrder(this.board!, fresh, this.lead + 150, (node) => fresh.includes(node as SVGElement) || isNew(node));
  }

  /**
   * What each element drawn on the board is, so a rebuilt board knows what was already on
   * screen. A kit can say (see \`identify\`); otherwise it's the element's kind, its place among
   * that kind and its colours, and a label is its text. Never pixel positions: the board's
   * size can differ between steps, and that mustn't make a curve count as new.
   */
  private identities(): Map<Element, string> {
    const out = new Map<Element, string>();
    const seen = new Map<string, number>();
    for (const obj of (this.board?.objectsList ?? []) as JXG.GeometryElement[]) {
      const node = obj.rendNode as unknown as Element | undefined;
      if (!node) continue;
      const own = node.getAttribute("data-exa-id");
      const type = obj.elType;
      let id: string;
      if (own) id = own;
      else if (type === "text") id = `text|${node.textContent ?? ""}`;
      else {
        const v = obj.visProp as Record<string, unknown>;
        const look = `${type}|${v.strokecolor}|${v.fillcolor}|${v.dash}`;
        const n = (seen.get(look) ?? 0) + 1;
        seen.set(look, n);
        id = `${look}|${n}`;
      }
      out.set(node, id);
    }
    return out;
  }

  /** Names what an element shows (a curve by its formula, say), so it's known again after a rebuild whatever else changed. */
  protected identify(el: JXG.GeometryElement, id: string): void {
    (el.rendNode as unknown as Element | undefined)?.setAttribute("data-exa-id", `${el.elType}|${id}`);
  }

  /** Keeps an element out of the draw-in after a rebuild: it animates itself. */
  protected hold(el: Element): void {
    this.held.add(el);
  }

  /** On a first build: anything else to bring in once the strokes have drawn (fills, dots). */
  protected drawnIn(): void {}

  /** Whether an element wasn't on screen before this rebuild (always, on a first build). */
  protected isNew(el: Element): boolean {
    const id = this.before && this.identities().get(el);
    return !this.before || id === undefined || !this.before.has(id);
  }

  /** The visible area: the model's ranges plus fixed pixel margins, whatever the window size. */
  private box(model: M, width: number, height: number): [number, number, number, number] {
    const { x, y } = this.ranges(model);
    const m = this.margin;
    const w = Math.max(1, width - m.left - m.right);
    const h = Math.max(1, height - m.top - m.bottom);
    let ux = (x[1] - x[0]) / w;
    let uy = (y[1] - y[0]) / h;
    let [x0, x1] = x;
    let [y0, y1] = y;
    if (this.equalAxes) {
      // Equal units: the tighter range grows about its middle, so all of both ranges stays in view.
      const u = Math.max(ux, uy);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      [x0, x1] = [cx - (u * w) / 2, cx + (u * w) / 2];
      [y0, y1] = [cy - (u * h) / 2, cy + (u * h) / 2];
      ux = uy = u;
    }
    return [x0 - m.left * ux, y1 + m.top * uy, x1 + m.right * ux, y0 - m.bottom * uy];
  }
}

/** Element attributes every scene shares: no JSXGraph highlight colours, no info boxes. */
export const quiet = { highlight: false, showInfobox: false } as const;

/** An HTML label styled by our CSS classes (see Stage.svelte), never JSXGraph's. */
export function label(cls: string, color: string, fontSize: number, extra: Record<string, unknown> = {}) {
  return { ...quiet, fixed: true, display: "html", cssClass: cls, highlightCssClass: cls, strokeColor: color, fontSize, transitionDuration: 0, ...extra };
}
