/**
 * Tap targets (docs/kits/style.md): whatever the learner presses or drags takes the press over
 * at least `--exa-hit` px each way on screen (theme.css: 24 in a desktop window, 44 in a narrow
 * one or under a finger). HTML controls get there with the `.exa-hit` class; an SVG handle with
 * a transparent hit circle sized by `minHit`, whatever the drawing's scale. Checked by
 * scripts/taps.mjs.
 */

/** The fallback when the theme isn't loaded (tests, a bare page). */
export const HIT_PX = 24;

/** The radius, in the drawing's units, that a hit circle needs: `r`, or more if that's under `px` across on screen. */
export function hitRadius(r: number, pxPerUnit: number, px = HIT_PX): number {
  return pxPerUnit > 0 && Number.isFinite(pxPerUnit) ? Math.max(r, px / 2 / pxPerUnit) : r;
}

/**
 * Svelte action for an SVG hit circle (`fill: transparent`, inside the handle that takes the
 * drag): sets its radius to `r` in the drawing's units, grown when the drawing is shown small,
 * so it always takes presses over --exa-hit px across. Leave `r` off the circle itself.
 *
 *   <circle class="hit" use:minHit={18} />
 */
export function minHit(node: SVGCircleElement, r: number) {
  let base = r;
  const svg = node.ownerSVGElement;
  const fit = () => {
    // The drawing's own scale, not the handle's: a landing or lifting handle's transform is only for show.
    const m = svg?.getScreenCTM();
    const px = parseFloat(getComputedStyle(node).getPropertyValue("--exa-hit")) || HIT_PX;
    node.setAttribute("r", String(hitRadius(base, m ? Math.hypot(m.a, m.b) : 0, px)));
  };
  fit();
  const resized = typeof ResizeObserver === "function" && svg ? new ResizeObserver(fit) : undefined;
  if (svg) resized?.observe(svg);
  // The window crossing the narrow width changes --exa-hit without resizing every drawing.
  const narrow = typeof matchMedia === "function" ? matchMedia("(max-width: 619px), (pointer: coarse)") : undefined;
  narrow?.addEventListener("change", fit);
  return {
    update(next: number) {
      base = next;
      fit();
    },
    destroy() {
      resized?.disconnect();
      narrow?.removeEventListener("change", fit);
    },
  };
}
