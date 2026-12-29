// Runs inside a page (see scripts/taps.mjs, kit-check.mjs): every target a person presses or drags
// (buttons, links, chips, slider tracks, handles, draggable points), and the size of the area that
// takes the press. The area is measured, not read off the element: from the target's centre, points
// a pixel apart are tried outward in all four directions, asking the page what's under each
// (elementFromPoint, so pointer-events and invisible hit circles count, and what covers the target
// doesn't). Returns [{ name, w, h, x, y }] for each target whose area is under `min` px either way.
// `within`: a CSS selector to measure only inside (a kit's visual); default the whole window.
async (min, within) => {
  const TARGETS =
    'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="slider"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="option"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
  const root = within ? document.querySelector(within) : document.querySelector(".workspace") ?? document.body;
  if (!root) return [];
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const shown = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05) return false;
    }
    return true;
  };
  const pressable = (el) => /pointer|grab|move|resize/.test(getComputedStyle(el).cursor);
  // A link inside running text is sized by its words (WCAG's inline exception).
  const inline = (el) => el.tagName === "A" && el.parentElement && /^(P|LI|SPAN|EM|STRONG)$/.test(el.parentElement.tagName) && el.parentElement.textContent.trim().length > el.textContent.trim().length + 10;
  const list = new Set();
  for (const el of root.querySelectorAll(TARGETS)) list.add(el);
  // An empty box with a cursor and nothing drawn (JSXGraph's hidden navigation bar) is nothing to press.
  const blank = (el) => !(el instanceof SVGElement) && !el.textContent.trim() && !el.children.length && getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)" && getComputedStyle(el).borderStyle === "none";
  // Anything else that shows a press or drag cursor: the outermost one, so a handle's parts count as one.
  for (const el of root.querySelectorAll("*")) if (pressable(el) && !blank(el) && !(el.parentElement && pressable(el.parentElement) && list.has(el.parentElement))) if (![...list].some((t) => t.contains(el))) list.add(el);
  const targets = [...list].filter((el) => {
    if (el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[inert], [aria-hidden='true']") || inline(el)) return false;
    // Nested targets: the inner one is what's pressed (a button inside a clickable row counts on its own).
    const r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 4 && shown(el);
  });
  const name = (el) => {
    const label = el.getAttribute("aria-label") ?? el.getAttribute("title") ?? el.textContent?.trim().replace(/\s+/g, " ").slice(0, 30);
    const cls = typeof el.className === "string" ? el.className : el.className?.baseVal ?? "";
    const where = el.closest(".frame")?.getAttribute("aria-label") ?? (el.closest(".steps") ? "steps panel" : el.closest(".controls, .stage") ? "controls" : el.closest("header") ? "header" : "");
    return `${el.tagName.toLowerCase()}${cls ? `.${cls.trim().split(/\s+/).filter((c) => !c.startsWith("svelte-"))[0] ?? ""}` : ""}${label ? ` "${label}"` : ""}${where ? ` in ${where}` : ""}`.replace(/\.(?= |$)/, "");
  };
  const owns = (el, hit) => !!hit && (el === hit || el.contains(hit) || (hit.closest("label")?.control ?? null) === el);
  const out = [];
  for (const el of targets) {
    // Measured where a learner would press it: scrolled to the middle of its panel, clear of the edges.
    el.scrollIntoView({ block: "center", inline: "nearest" });
    await frame();
    const r = el.getBoundingClientRect();
    // Where to press it: its centre, or the centre of one of its own shapes that takes the press.
    const spots = [[r.x + r.width / 2, r.y + r.height / 2], ...[...el.querySelectorAll("circle, rect, ellipse, path, polygon")].map((s) => s.getBoundingClientRect()).sort((a, b) => a.width * a.height - b.width * b.height).map((b) => [b.x + b.width / 2, b.y + b.height / 2])];
    const at = spots.find(([x, y]) => owns(el, document.elementFromPoint(x, y)));
    if (!at) continue; // Covered or off screen: the drag gate reports a handle it can't reach.
    const reach = (dx, dy) => {
      let k = 0;
      while (k < min && owns(el, document.elementFromPoint(at[0] + dx * (k + 1), at[1] + dy * (k + 1)))) k++;
      return k;
    };
    const w = reach(-1, 0) + reach(1, 0) + 1;
    const h = reach(0, -1) + reach(0, 1) + 1;
    if (w < min - 1 || h < min - 1) out.push({ name: name(el), w, h, x: Math.round(at[0]), y: Math.round(at[1]) });
  }
  // JSXGraph (the maths kit) finds the point under the pointer itself, within a precision that
  // depends on the device (mouse or touch, as the window's size stands for here), not from the page.
  for (const board of Object.values(window.JXG?.boards ?? {})) {
    if (!root.contains(board.containerObj)) continue;
    const device = min >= 44 ? "touch" : "mouse";
    for (const o of board.objectsList) {
      if (o.elementClass !== window.JXG.OBJECT_CLASS_POINT || o.evalVisProp("fixed") || !o.evalVisProp("visible") || !o.isDraggable) continue;
      const own = o.evalVisProp("precision");
      const prec = own && typeof own === "object" ? own[device] : board.options.precision[device];
      let r = parseFloat(o.evalVisProp("size"));
      if (o.evalVisProp("sizeunit") === "user") r *= Math.sqrt(Math.abs(board.unitX * board.unitY));
      r = Math.max(r + parseFloat(o.evalVisProp("strokewidth")) * 0.5, prec);
      // point.js hasPoint: |dx| < r + 2 and |dy| < r + 2.
      const size = Math.floor(2 * (r + 2));
      const frameName = board.containerObj.closest(".frame")?.getAttribute("aria-label") ?? "a board";
      if (size < min - 1) out.push({ name: `point ${o.name || o.id} in ${frameName}`, w: size, h: size, x: Math.round(o.coords.scrCoords[1]), y: Math.round(o.coords.scrCoords[2]) });
    }
  }
  return out;
};
