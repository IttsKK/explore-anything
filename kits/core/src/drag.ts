export interface Point {
  x: number;
  y: number;
}

interface DragOptions {
  /** Called with the pointer position in the owning SVG's user units. */
  move(p: Point): void;
  end?(): void;
  start?(): void;
  disabled?: boolean;
}

/** Svelte action: drag an SVG element, reporting positions in SVG coordinates. */
export function draggable(node: SVGElement, options: DragOptions) {
  let opts = options;
  const svg = node.ownerSVGElement ?? (node as SVGSVGElement);
  const toSvg = (e: PointerEvent): Point => {
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const onMove = (e: PointerEvent) => opts.move(toSvg(e));
  const capture = (e: PointerEvent, on: boolean) => {
    try {
      if (on) node.setPointerCapture(e.pointerId);
      else node.releasePointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-released pointers can't be captured; dragging still works.
    }
  };
  let dragging = false;
  const onUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    capture(e, false);
    node.removeEventListener("pointermove", onMove);
    node.removeEventListener("pointerup", onUp);
    node.removeEventListener("pointercancel", onUp);
    node.removeEventListener("lostpointercapture", onUp);
    node.style.cursor = "grab";
    holdGrab(false);
    opts.end?.();
  };
  const onDown = (e: PointerEvent) => {
    if (opts.disabled || e.button > 0) return;
    e.preventDefault();
    dragging = true;
    capture(e, true);
    node.style.cursor = "grabbing";
    holdGrab(true);
    opts.start?.();
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
    // If the system takes the pointer away (window loses focus mid-drag), end cleanly rather than stick.
    node.addEventListener("lostpointercapture", onUp);
    onMove(e);
  };
  node.style.cursor = opts.disabled ? "default" : "grab";
  node.style.touchAction = "none";
  node.addEventListener("pointerdown", onDown);
  return {
    update(next: DragOptions) {
      opts = next;
      node.style.cursor = opts.disabled ? "default" : "grab";
    },
    destroy() {
      node.removeEventListener("pointerdown", onDown);
    },
  };
}

/** While anything is being dragged, the whole page shows a grabbing hand and nothing can be selected. */
export function holdGrab(on: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("exa-grabbing", on);
}
