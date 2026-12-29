// Runs inside the demo page (see playtest.mjs): watches the visual while the play-tester
// drives a lesson, and reports what a person would notice. `window.exa` is the demo's runtime.
//
// Checks, for every kit:
// - flicker: something shaking back and forth, frame to frame (in place or in size), or
//   blinking in and out: never on purpose
// - jumps: something sits still, moves in one frame with nobody touching it, then sits still
//   (a lesson value stepping, say a count going 5 → 6, moves things on purpose: not a jump)
// - redraws: something already on screen draws itself in again
// - overlaps: two labels on top of each other once things are at rest
// - off-frame: a label poking out of its component's frame
// - small text: words on the visual under 11px
// - empty: a component that drew nothing
// - errors: anything logged with console.error, and uncaught errors
(() => {
  if (window.__lp) return;
  const STILL = 6;
  /** The smallest text allowed on the visual (docs/kits/style.md). */
  const MIN_TEXT = 11;
  const JUMP = 2;
  const errors = [];
  const error = console.error.bind(console);
  console.error = (...args) => {
    errors.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(" ").slice(0, 300));
    error(...args);
  };
  addEventListener("error", (e) => errors.push(String(e.message).slice(0, 300)));
  addEventListener("unhandledrejection", (e) => errors.push(String(e.reason?.message ?? e.reason).slice(0, 300)));

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const visual = () => document.querySelector(".stage .visual");
  const isLabel = (el) => el.tagName === "DIV" && el.children.length === 0 && el.textContent.trim() !== "";
  const shown = (el) => {
    const s = getComputedStyle(el);
    return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.05;
  };

  // Labels are known by their text, so one redrawn in a new spot still counts as moving;
  // shapes by which element they are, since others coming and going would renumber them.
  const ids = new WeakMap();
  let made = 0;
  const keyOf = (el, seen) => {
    if (!isLabel(el)) {
      if (!ids.has(el)) ids.set(el, ++made);
      return `${el.tagName.toLowerCase()} ${ids.get(el)}`;
    }
    const base = `label ${JSON.stringify(el.textContent.trim().slice(0, 24))}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n > 1 ? `${base} #${n}` : base;
  };

  /**
   * What a shape is, as far as the page can tell: the kit's own name for it, else its look
   * (a board redrawn from scratch has all new elements), else the element itself (one styled
   * by CSS, which stays put between frames).
   */
  const signature = (el) =>
    el.getAttribute("data-exa-id") ?? (el.hasAttribute("stroke") ? `${el.tagName}|${el.getAttribute("stroke")}|${el.getAttribute("stroke-dasharray")}` : el);
  const describe = (what) => (typeof what === "string" ? what.split("|").slice(0, 2).join(" ") : `${what.tagName.toLowerCase()}.${[...what.classList].join(".")}`);
  /** The lesson's values right now, to tell motion they drive from motion on its own. */
  const values = () => JSON.stringify(window.exa?.current ?? {});
  // A beat drawing a part in is the lesson's choreography, not a redraw.
  // So are the dots of a flow beat, which run again when the learner comes back to the step.
  const drawsIn = (a) => a.id !== "exa-beat" && a.animationName !== "exa-beat-flow" && a.effect?.getKeyframes?.().some((k) => "strokeDashoffset" in k);

  /** Does `go` (if given), then samples where everything is, every frame, for `ms`; then lists jumps and redraws. */
  async function watch(ms, go) {
    const was = visual();
    const before = new Set(was ? [...was.querySelectorAll("path, line, polygon, polyline, circle, ellipse")].map(signature) : []);
    const known = new Set(document.getAnimations());
    await go?.();
    const redrawn = new Set();
    const tracks = new Map();
    /** Frames (by time) in which a lesson value changed. */
    const driven = new Set();
    let last = values();
    const t0 = performance.now();
    let frames = 0;
    while (performance.now() - t0 < ms) {
      await frame();
      frames++;
      const t = Math.round(performance.now() - t0);
      const now0 = values();
      if (now0 !== last) driven.add(t);
      last = now0;
      for (const a of document.getAnimations()) {
        if (known.has(a)) continue;
        known.add(a);
        const target = a.effect?.target;
        if (target && visual()?.contains(target) && drawsIn(a) && before.has(signature(target))) redrawn.add(signature(target));
      }
      const now = visual();
      if (!now) continue;
      const seen = new Map();
      for (const el of now.querySelectorAll("div, svg, path, ellipse, circle, line, polygon, polyline, rect, text, image")) {
        if (el.tagName === "DIV" && !isLabel(el)) continue;
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        // A part beats hold back isn't on screen yet: where it waits doesn't count as a place it jumped from.
        if (getComputedStyle(el).visibility === "hidden") continue;
        const key = keyOf(el, seen);
        if (!tracks.has(key)) tracks.set(key, []);
        tracks.get(key).push([t, r.x, r.y, r.width, r.height, frames]);
      }
    }
    const issues = [];
    // What a value drives is drawn in the frame it changes, or the next.
    const drivenAt = (track, i) => [i, i - 1, i - 2].some((k) => k >= 0 && driven.has(track[k][0]));
    const still = (track, from, to) => track.slice(from, to).every(([, x, y], k, all) => k === 0 || Math.hypot(x - all[k - 1][1], y - all[k - 1][2]) < 0.5);
    for (const [key, track] of tracks) {
      for (let i = STILL; i < track.length - STILL; i++) {
        const [t, x, y] = track[i];
        const d = Math.hypot(x - track[i - 1][1], y - track[i - 1][2]);
        if (d >= JUMP && !drivenAt(track, i) && still(track, i - STILL, i) && still(track, i, i + STILL)) issues.push(`jump: ${key} moved ${d.toFixed(0)}px on its own at ${t}ms`);
      }
    }
    for (const [key, track] of tracks) {
      const flick = flicker(track);
      if (flick) issues.push(`flicker: ${key} ${flick}`);
    }
    for (const what of redrawn) issues.push(`redraw: ${describe(what)} was already on screen but drew in again`);
    return issues;
  }

  /**
   * Shaking back and forth: a position or size that reverses direction frame after frame
   * (A, B, A, B…), or a thing that keeps blinking out and back. Real motion, even a
   * swinging pendulum, doesn't reverse every frame.
   */
  function flicker(track) {
    const names = ["", "left/right", "up/down", "in width", "in height"];
    for (const dim of [1, 2, 3, 4]) {
      let run = 0;
      for (let i = 2; i < track.length; i++) {
        const a = track[i - 1][dim] - track[i - 2][dim];
        const b = track[i][dim] - track[i - 1][dim];
        const consecutive = track[i][5] - track[i - 2][5] === 2;
        run = consecutive && Math.abs(a) >= 1.5 && Math.abs(b) >= 1.5 && Math.sign(a) !== Math.sign(b) ? run + 1 : 0;
        if (run >= 3) return `shakes ${names[dim]} (${Math.abs(b).toFixed(0)}px, frame after frame) at ${track[i][0]}ms`;
      }
    }
    let gaps = 0;
    for (let i = 1; i < track.length; i++) if (track[i][5] - track[i - 1][5] > 1) gaps++;
    return gaps >= 3 ? `blinks out and back ${gaps} times` : "";
  }

  /** What the learner can drag on the visual: elements that set a grab, move or resize cursor. */
  let found = [];
  function handles() {
    const root = visual();
    if (!root) return [];
    const draggy = (el) => /grab|move|resize/.test(getComputedStyle(el).cursor);
    found = [];
    for (const el of root.querySelectorAll("*")) {
      if (!draggy(el) || (el.parentElement && draggy(el.parentElement) && el.parentElement !== root)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || !shown(el)) continue;
      found.push(el);
    }
    found = found.slice(0, 8);
    return found.map((el) => ({ ...centre(el), name: el.getAttribute("aria-label") ?? describe(el) }));
  }
  const centre = (el) => {
    // A handle that draws more than its grip (a dial's track) marks where to press: data-grip.
    const r = (el.querySelector("[data-grip]") ?? el).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  /**
   * Brings handle `i` into view as a learner would (scrolling the page), then says where to
   * press it, or what covers it there (a button, the step text): a handle the learner can't reach.
   */
  async function reach(i) {
    const el = found[i];
    if (!el?.isConnected) return null;
    el.scrollIntoView({ block: "center", inline: "center" });
    await frame();
    await frame();
    const { x, y } = centre(el);
    const top = document.elementFromPoint(x, y);
    const covered = top && !el.contains(top) && !top.contains(el) ? describe(top) : "";
    return { x, y, covered };
  }

  /** Where handle `i` (from the last handles()) is now, after the next frame; null if it's gone. */
  async function handleAt(i) {
    await frame();
    const el = found[i];
    return el?.isConnected ? centre(el) : null;
  }

  /** Once things are still: labels on top of each other, or outside their component. */
  function atRest() {
    const root = visual();
    if (!root) return [];
    const issues = [];
    // Words on the visual: HTML labels and SVG text alike.
    const words = [...root.querySelectorAll("div, text")]
      .filter((el) => (el.tagName === "text" ? el.textContent.trim() !== "" : isLabel(el)) && shown(el))
      .map((el) => ({ el, r: el.getBoundingClientRect(), name: JSON.stringify(el.textContent.trim().slice(0, 30)) }))
      .filter(({ r }) => r.width > 0);
    for (let i = 0; i < words.length; i++) {
      for (let j = i + 1; j < words.length; j++) {
        const a = words[i].r;
        const b = words[j].r;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left) - 2;
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) - 2;
        if (w > 0 && h > 0) issues.push(`overlap: ${words[i].name} and ${words[j].name}`);
      }
    }
    for (const { el, r, name } of words) {
      const box = el.closest(".frame")?.getBoundingClientRect();
      if (box && (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1)) issues.push(`off-frame: ${name} pokes out of its component`);
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < MIN_TEXT) issues.push(`small text: ${name} is ${size.toFixed(1)}px (at least ${MIN_TEXT}px)`);
    }
    // Every component draws something once it's settled.
    for (const frame of root.querySelectorAll(".frame")) {
      const drawn = [...frame.querySelectorAll("path, line, circle, ellipse, rect, polygon, polyline, text, img, canvas, div")].some((el) => {
        const r = el.getBoundingClientRect();
        return r.width * r.height > 4 && shown(el) && !el.classList.contains("frame") && !el.classList.contains("content");
      });
      if (!drawn) issues.push(`empty: ${frame.getAttribute("aria-label")} drew nothing`);
    }
    return issues;
  }

  const key = (k) => dispatchEvent(new KeyboardEvent("keydown", { key: k }));
  const rt = () => window.exa;

  /** Works the step like a learner: answers its task, moves every control, plays, then undoes and resets. Returns what it saw. */
  async function interact() {
    const r = rt();
    const ws = r.workspace;
    const step = ws.steps[ws.at];
    const issues = [];
    const doing = (what) => (window.__lp.doing = what);
    const settle = async (what) => {
      doing(`settling after: ${what}`);
      for (const i of await watch(1200)) issues.push(`${what} → ${i}`);
      for (const i of atRest()) issues.push(`${what} → ${i}`);
    };
    const task = step?.task;
    if (task?.type === "choice" || task?.type === "predict") {
      const right = task.options.findIndex((o) => o.correct);
      const wrong = task.options.findIndex((o) => !o.correct);
      if (task.type === "choice" && wrong >= 0) {
        key(String(wrong + 1));
        await settle("wrong answer");
      }
      key(String(right + 1));
      // A prediction is only chosen until it's locked in.
      if (task.type === "predict") {
        await sleep(150);
        key("Enter");
      }
      await settle("right answer");
    } else if (task?.type === "estimate") {
      const d = r.model.values[task.guess];
      if (d) r.setValue(task.guess, d.min + (d.max - d.min) * 0.37, true);
      await sleep(100);
      key("Enter");
      await settle("estimate checked");
    }
    for (const name of step?.controls ?? []) {
      const d = r.model.values[name];
      if (!d) continue;
      const start = r.current[name] ?? d.value;
      const path = [...Array(40)].map((_, i) => d.min + ((d.max - d.min) * i) / 39);
      doing(`dragging ${name}`);
      for (const v of [...path, ...path.reverse(), start]) {
        r.setValue(name, v, false);
        await frame();
      }
      r.setValue(name, start, true);
      await settle(`dragged ${name}`);
    }
    for (const button of document.querySelectorAll(".controls .play:not(:disabled)")) {
      doing(`playing ${button.getAttribute("aria-label")}`);
      button.click();
      await sleep(2500);
      if (button.classList.contains("on")) button.click();
      await settle(`played ${button.getAttribute("aria-label")?.replace(/^(Play|Pause) /, "")}`);
    }
    doing("undoing");
    for (let i = 0; i < 200 && r.canUndo; i++) r.undo();
    await settle("undo");
    r.reset();
    await settle("reset");
    return issues;
  }

  /**
   * Answers option i of a choice or predict the way a learner would: picks it, locks a
   * prediction in, then (for a wrong prediction, whose picture is held) presses on to
   * see what happens. Checks the visual after each, so every answer's picture is played.
   */
  async function answer(i) {
    const step = rt().workspace.steps[rt().workspace.at];
    const task = step?.task;
    const issues = [];
    if (!task?.options?.[i]) return issues;
    const settle = async (what) => {
      window.__lp.doing = `settling after: ${what}`;
      for (const x of await watch(1200)) issues.push(`${what} → ${x}`);
      for (const x of atRest()) issues.push(`${what} → ${x}`);
    };
    const label = `answer ${i + 1} "${task.options[i].label.slice(0, 30)}"`;
    key(String(i + 1));
    if (task.type === "predict") {
      await sleep(150);
      // A learner locks in with the button, not Enter: it must be there (a one-step lesson once hid it).
      const lock = [...document.querySelectorAll(".steps button")].find((b) => /Lock it in/.test(b.textContent) && b.offsetParent);
      if (!lock || lock.disabled) issues.push(`${label}: no "Lock it in" button to commit the prediction`);
      key("Enter");
      await settle(`${label}, locked in`);
      if (!task.options[i].correct && task.reveal?.length) {
        key("Enter");
        await settle(`${label}, see what happens`);
      }
    } else await settle(label);
    return issues;
  }

  window.__lp = {
    watch,
    atRest,
    interact,
    answer,
    handles,
    handleAt,
    reach,
    /** Errors logged since the last call. */
    errors: () => errors.splice(0),
    /** Starts something, then watches it, without waiting: the caller can screenshot meanwhile. */
    start(go, ms) {
      this.pending = (async () => [...(await watch(ms, go)), ...atRest()])();
    },
    finish() {
      return this.pending;
    },
  };
})();
