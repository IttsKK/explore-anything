import JXG from "jsxgraph";

let clips = 0;
type ClipTo = "ranges" | "frame";
/** How far the axes run past the ranges, in pixels. */
const AXIS_OVERHANG = 6;

/** The parts of JSXGraph's SVG renderer the clip to the ranges works with (its typings leave them out). */
interface Clipper {
  defs: SVGDefsElement;
  setClipPath(el: { rendNode: SVGElement }, on: boolean): Clipper;
}

export class BoardClip {
  private clips: Record<ClipTo, { rect: SVGRectElement; url: string }> | undefined;
  private kept = new Map<unknown, string>();

  constructor(
    private readonly board: JXG.Board,
    private readonly shown: { x: [number, number]; y: [number, number] },
  ) {}

  clip(el: JXG.GeometryElement, to: ClipTo): void {
    const board = this.board;
    if (!this.clips) {
      const renderer = board.renderer as unknown as Clipper;
      const ns = "http://www.w3.org/2000/svg";
      const make = (): { rect: SVGRectElement; url: string } => {
        const clip = document.createElementNS(ns, "clipPath");
        clip.id = `exa-clip-${++clips}`;
        const rect = document.createElementNS(ns, "rect");
        clip.append(rect);
        renderer.defs.append(clip);
        return { rect, url: `url(#${clip.id})` };
      };
      this.clips = { ranges: make(), frame: make() };
      this.place();
      // JSXGraph sets each element's clip (to the whole board) as an inline style on every update;
      // the elements we keep get ours instead.
      const kept = this.kept;
      const own = renderer.setClipPath.bind(renderer);
      renderer.setClipPath = (e, on) => {
        const url = kept.get(e);
        if (!url) return own(e, on);
        e.rendNode.style.clipPath = url;
        return renderer;
      };
    }
    const url = this.clips[to].url;
    this.kept.set(el, url);
    el.rendNode.style.clipPath = url;
  }

  place(): void {
    const board = this.board;
    if (!this.clips) return;
    const { x, y } = this.shown;
    const [, left, top] = new JXG.Coords(JXG.COORDS_BY_USER, [x[0], y[1]], board).scrCoords as number[];
    const [, right, bottom] = new JXG.Coords(JXG.COORDS_BY_USER, [x[1], y[0]], board).scrCoords as number[];
    const place = (rect: SVGRectElement, l: number, t: number, r: number, b: number) => {
      rect.setAttribute("x", String(l));
      rect.setAttribute("y", String(t));
      rect.setAttribute("width", String(Math.max(0, r - l)));
      rect.setAttribute("height", String(Math.max(0, b - t)));
    };
    // A little slack, so a stroke lying along an edge isn't cut in half.
    const slack = 2;
    place(this.clips.ranges.rect, left! - slack, top! - slack, right! + slack, bottom! + slack);
    // The axes reach a little past the ranges, and no further: not into empty space with equal
    // units, nor through an axis's name in the margin.
    const o = AXIS_OVERHANG;
    place(this.clips.frame.rect, left! - o, top! - o, right! + o, bottom! + o);
  }
}
