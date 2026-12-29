/**
 * Choreography: things are drawn in, never dropped in. Axes first, then the
 * main stroke, then points, then derived lines, then the question.
 */
export const EASE = "cubic-bezier(.45,0,.2,1)";
export const EASE_OUT = "cubic-bezier(.2,.7,.2,1)";
export const SPRING = "cubic-bezier(.2,1.4,.4,1)";

/** Offsets (ms) from a component's enterDelay for each layer of the drawing. */
export const BEAT = { frame: 0, stroke: 350, point: 1250, derived: 1450, label: 1550, done: 2000 } as const;

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

interface DrawOptions {
  delay?: number;
  duration?: number;
  easing?: string;
}

/** Svelte action: draws an SVG stroke in once, then gets out of the way. */
export function drawIn(node: SVGGeometryElement, { delay = 0, duration = 900, easing = EASE }: DrawOptions = {}) {
  if (reducedMotion()) return;
  node.setAttribute("pathLength", "1");
  const anim = node.animate([{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], {
    duration,
    delay,
    easing,
    fill: "backwards",
  });
  anim.onfinish = () => node.removeAttribute("pathLength");
  return { destroy: () => anim.cancel() };
}

/**
 * Svelte action: fades (and optionally lifts) an element in, up to whatever opacity it has.
 * The animation names only where it starts: its end is left implicit, so it lands on the
 * element's own opacity as it is at each moment (a hidden shape stays hidden; one whose
 * opacity changes mid-fade follows it) rather than on a fixed 1.
 */
export function fadeIn(node: Element, { delay = 0, duration = 350, lift = 0 }: { delay?: number; duration?: number; lift?: number } = {}) {
  if (reducedMotion()) return;
  // Opacity only unless lifting: a CSS transform would override an SVG element's own
  // transform attribute (moving it to 0,0) while it plays. To lift one, wrap it in a <g>.
  // offset: 0 is required. A lone keyframe with no offset is treated as the END (offset 1),
  // which would fade the element out and show it at full opacity during the delay.
  const from = lift ? { offset: 0, opacity: 0, transform: `translateY(${lift}px)` } : { offset: 0, opacity: 0 };
  const anim = node.animate([from], { duration, delay, easing: EASE_OUT, fill: "backwards" });
  return { destroy: () => anim.cancel() };
}

/** Svelte action: a point lands with a small overshoot. */
export function land(node: SVGElement, { delay = 0 }: { delay?: number } = {}) {
  if (reducedMotion()) return;
  node.style.transformBox = "fill-box";
  node.style.transformOrigin = "center";
  const anim = node.animate([{ opacity: 0, transform: "scale(.2)" }, { opacity: 1, transform: "scale(1)" }], {
    duration: 380,
    delay,
    easing: SPRING,
    fill: "backwards",
  });
  return { destroy: () => anim.cancel() };
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** A single ring that goes out from a point: the "you got it" signal. */
export function pulse(svg: SVGSVGElement, x: number, y: number, color = "var(--exa-ok)") {
  if (reducedMotion()) return;
  const ring = document.createElementNS(SVG_NS, "circle");
  for (const [k, v] of Object.entries({ cx: x, cy: y, r: 6, fill: "none", stroke: color, "stroke-width": 1.2 })) ring.setAttribute(k, String(v));
  svg.appendChild(ring);
  ring.animate([{ r: 6, opacity: 0.9 }, { r: 26, opacity: 0 }] as Keyframe[], { duration: 800, easing: EASE_OUT, fill: "forwards" }).onfinish = () => ring.remove();
}

const easeIn = (t: number) => t * t;

/** Svelte transition: an item that leaves shrinks and fades rather than vanishing. */
export function shrink(_node: Element, { duration = 260 }: { duration?: number } = {}) {
  return {
    duration: reducedMotion() ? 0 : duration,
    easing: easeIn,
    css: (t: number) => `opacity: ${t}; transform: scale(${0.4 + 0.6 * t})`,
  };
}

/** Svelte transition: a quick fade, for lines and words that go. */
export function fadeOut(_node: Element, { duration = 220 }: { duration?: number } = {}) {
  return { duration: reducedMotion() ? 0 : duration, css: (t: number) => `opacity: ${t}` };
}
