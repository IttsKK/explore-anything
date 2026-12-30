// The code an agent writes for a live scene runs beside this file, inside a sandboxed frame.
// Explore Anything owns how things look and move (this file); the agent owns what happens.
// Plain script, no build step: see frame.ts for how the page is put together.
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const boot = window.__EXA__;
  // An explainer's picture has the whole window's width (frame.ts sets the viewBox to match).
  const W = boot.wide ? 800 : 500;
  const H = 400;
  const checking = !!boot.check;
  // A check runs the same scene more than once and compares: chance falls the same way each time.
  if (checking) { let s = 7; Math.random = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); }
  const post = (msg) => parent.postMessage({ exa: boot.key, ...msg }, "*");
  // Before any of the author's code: the frame itself is alive, whatever happens next.
  post({ type: "hello" });

  // ---- trouble: said once, in words the author can act on ----
  const errors = [];
  const notes = new Set();
  /** What the learner would trip over: worth another edit. */
  const fixes = new Set();
  function fail(e) {
    const text = String(e?.message ?? e);
    const line = /scene:(\d+)/.exec(String(e?.stack ?? ""))?.[1];
    const said = line ? `${text} (line ${line} of code)` : text;
    if (errors.includes(said)) return;
    errors.push(said);
    post({ type: "error", message: said });
  }
  // The browser's own remark that a layout took two goes, not a mistake in anyone's code.
  addEventListener("error", (e) => { if (!/^ResizeObserver loop/.test(e.message)) fail(e.error ?? e.message); });
  addEventListener("unhandledrejection", (e) => fail(e.reason));
  const safely = (fn) => (...args) => {
    try { return fn(...args); } catch (e) { fail(e); }
  };

  /** Tidying of ours (moving labels, spacing buttons): if it slips, the lesson goes on untidied. Logged for us, never blamed on the scene. */
  const polish = (fn, otherwise) => (...args) => {
    try { return fn(...args); } catch (e) { console.error(`Tidying slipped in ${fn.name}: ${e?.message ?? e}`); return otherwise; }
  };

  // Loops in the author's code call this (server/src/live-code.ts adds it): one that never ends stops with a message instead of freezing the window.
  let ticks = 0;
  let turn = 0;
  window.__tick = () => {
    if (++ticks % 2000) return;
    const now = performance.now();
    if (!turn) { turn = now; setTimeout(() => (turn = 0)); }
    else if (now - turn > 1500) throw new Error("A loop ran for more than 1.5 s without finishing");
  };

  // ---- time: one clock, so a check can run seconds of the scene in an instant ----
  let now = 0;
  let last = 0;
  const loops = new Set();
  let queue = [];
  let looping = false;
  function advance(dt) {
    now += dt;
    steer(dt);
    looping = true;
    for (const f of [...loops]) safely(f)(dt, now);
    looping = false;
    const due = queue;
    queue = [];
    for (const f of due) safely(f)(now * 1000);
  }
  /**
   * Moving a slider often starts a run over, and it moves many times on its way. Run in between, each start
   * would play a frame or two and jump back: a stutter. So while the learner has hold of a setting, a scene
   * that keeps putting things back where they started waits there, and runs once when they let go.
   * One that only takes the new setting on board (a wheel turning faster) never puts anything back, and goes on.
   */
  let holding = false;
  let restarting = false;
  let watching = false;
  const starts = new WeakMap();
  const PLACES = ["x", "y", "rotate", "x1", "y1", "x2", "y2"];
  function hold(on) { holding = on; if (!on) restarting = false; }
  function placed(part, props) {
    const start = starts.get(part) ?? {};
    for (const k of PLACES) {
      if (props[k] === undefined) continue;
      if (holding && start[k] === props[k] && part.props[k] !== props[k]) restarting = true;
      start[k] = props[k];
    }
    starts.set(part, start);
  }
  function watch(fn) { watching = true; try { fn(); } finally { watching = false; } }
  const realFrame = window.requestAnimationFrame.bind(window);
  function frame(t) {
    // A hidden or stalled window resumes where it was rather than leaping ahead.
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0);
    last = t;
    if (dt > 0 && !restarting) advance(dt);
    if (tight.size) snug();
    else if (small > 1 && performance.now() - grewAt > 350) grow();
    realFrame(frame);
  }
  if (!checking) realFrame(frame);
  // Whatever moved the picture (a line of words, the window's own layout), what sits on it follows.
  let stood;
  if (!checking) setInterval(() => {
    if (!over.childElementCount || document.hidden) return;
    const r = svg.getBoundingClientRect(), at = `${r.top}|${r.left}|${r.width}|${r.height}`;
    if (at !== stood) { stood = at; fit(); }
  }, 200);
  window.requestAnimationFrame = (f) => queue.push(f);

  // ---- colours: names, or exa.rgb / hsl / light / mix when the colour itself is the subject ----
  const TONES = {
    accent: "accent", accent2: "accent-2", ok: "ok", warn: "warn", cold: "cold", cool: "cool", warm: "warm", hot: "hot",
    ink: "ink", text: "text", muted: "muted", faint: "faint", axis: "axis", grid: "grid", surface: "surface", panel: "stock",
    accentSoft: "accent-soft", accent2Soft: "accent-2-soft", okSoft: "ok-soft", warnSoft: "warn-soft",
    // What real things look like, tuned for light and dark.
    red: "hue-red", orange: "hue-orange", yellow: "hue-yellow", green: "hue-green", teal: "hue-teal", blue: "hue-blue", purple: "hue-purple", pink: "hue-pink",
    black: "hue-black", brown: "hue-brown", grey: "hue-grey", gray: "hue-grey", gold: "hue-gold", silver: "hue-silver", copper: "hue-copper",
    skinLight: "hue-skin-light", skinMid: "hue-skin-mid", skinDeep: "hue-skin-deep",
  };
  /** An exact colour, made only by the functions below, so a stray hex in a scene is still called out. */
  class Colour { constructor(css) { this.css = css; } toString() { return this.css; } }
  const byte = (n, name) => { if (!Number.isFinite(n)) throw new Error(`${name} needs finite numbers`); return Math.round(Math.min(255, Math.max(0, n))); };
  const rgb = (r, g, b) => new Colour(`rgb(${byte(r, "exa.rgb")},${byte(g, "exa.rgb")},${byte(b, "exa.rgb")})`);
  /** About how light of one wavelength looks on a screen; black outside what eyes see. */
  function light(nm) {
    if (!Number.isFinite(nm)) throw new Error("exa.light needs a wavelength in nm");
    const [r, g, b] = nm < 380 || nm > 750 ? [0, 0, 0] : nm < 440 ? [(440 - nm) / 60, 0, 1] : nm < 490 ? [0, (nm - 440) / 50, 1] : nm < 510 ? [0, 1, (510 - nm) / 20] : nm < 580 ? [(nm - 510) / 70, 1, 0] : nm < 645 ? [1, (645 - nm) / 65, 0] : [1, 0, 0];
    const edge = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (750 - nm)) / 50 : 1;
    return rgb(...[r, g, b].map((v) => (v > 0 && edge > 0 ? 255 * (v * edge) ** 0.8 : 0)));
  }
  const shades = new Map();
  /** A run of colours as one fill, left to right or top to bottom. */
  function shade(list, down) {
    const stops = list.map(paint);
    const key = (down ? "d" : "a") + stops.join("|");
    if (!shades.has(key)) {
      const g = document.createElementNS(NS, "linearGradient");
      g.id = "shade" + shades.size;
      for (const [k, v] of Object.entries(down ? { x1: 0, y1: 0, x2: 0, y2: 1 } : { x1: 0, y1: 0, x2: 1, y2: 0 })) g.setAttribute(k, v);
      stops.forEach((c, i) => {
        const s = document.createElementNS(NS, "stop");
        s.setAttribute("offset", String(stops.length > 1 ? i / (stops.length - 1) : 0));
        s.style.stopColor = c === "none" ? "transparent" : c;
        g.append(s);
      });
      if (shades.size > 200) throw new Error("More than 200 different gradients: make the gradient once and reuse it");
      defs().append(g);
      shades.set(key, `url(#${g.id})`);
    }
    return shades.get(key);
  }
  let store;
  const defs = () => { if (!store) { store = document.createElementNS(NS, "defs"); svg.prepend(store); } return store; };
  function paint(c) {
    if (c === undefined || c === null || c === "none" || c === "transparent") return "none";
    if (c instanceof Colour) return c.css;
    if (Array.isArray(c)) return shade(c);
    if (c.down) return shade(c.down, true);
    const name = String(c);
    // Snow, paper, the sun at noon: white by day and by night.
    if (name === "white") return "oklch(0.985 0.002 250)";
    if (Object.hasOwn(TONES, name)) return `var(--exa-${TONES[name]})`;
    fixes.add(`"${name.slice(0, 24)}" isn't an Explore Anything colour, so it was drawn grey. Use a name (${Object.keys(TONES).slice(0, 34).join(", ")}), or exa.rgb(r,g,b), exa.hsl(h,s,l), exa.light(nm) when the exact colour is what the step is about`);
    return "var(--exa-muted)";
  }

  const svg = document.getElementById("stage");
  // Scenery that scrolls or runs on stops at the picture's edge, whatever shape the window is.
  // In a narrow window the picture shrinks; its words shrink less, so they can still be read.
  let small = 1;
  const stageBox = () => { const r = svg.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H); return { k, left: r.left + (r.width - W * k) / 2, top: r.top + (r.height - H * k) / 2 }; };
  const fit = polish(function fit() {
    const { k, left, top } = stageBox();
    if (!(k > 0)) return;
    small = Math.min(1.2, Math.max(1, 0.82 / k));
    svg.style.setProperty("--small", String(small));
    grewAt = -1e9;
    if (!phone()) for (const e of svg.querySelectorAll("text, [data-boxed]")) if (grown.delete(e)) { e.style.removeProperty("--small"); e.style.translate = ""; }
    svg.style.clipPath = `inset(${(svg.clientHeight - H * k) / 2}px ${(svg.clientWidth - W * k) / 2}px round 10px)`;
    const at = Math.min(1, Math.max(0.72, k * 1.1));
    const [from, to] = [left, left + W * k];
    const boxes = [...over.children].map((b) => {
      b.style.setProperty("--at", String(at));
      // A box to type in is as wide in the picture as it was laid out to be.
      if (b.dataset.w) b.style.width = `${Math.max(120, Math.min(b.dataset.w, (b.dataset.w * k) / at))}px`;
      const half = (b.offsetWidth * at) / 2, tall = (b.offsetHeight * at) / 2;
      // Whole, whatever its words or the window's width: held inside the picture's sides.
      const x = Math.max(from + half, Math.min(to - half, left + b.dataset.x * k));
      return { b, half, tall, x: half * 2 < to - from ? x : (from + to) / 2, y: top + b.dataset.y * k };
    });
    // Side by side with room to spare, they can still meet in a small window: moved apart as far as there's room.
    const shown = boxes.filter((b) => b.half).sort((a, b) => a.x - b.x);
    for (let i = 1; i < shown.length; i++) for (const a of shown.slice(0, i)) {
      const b = shown[i], meet = a.half + b.half + 6 - (b.x - a.x);
      if (meet <= 0 || Math.abs(a.y - b.y) >= a.tall + b.tall || meet > a.half + b.half) continue;
      const right = Math.min(meet, Math.max(0, to - b.half - b.x));
      b.x += right;
      a.x -= Math.min(meet - right, Math.max(0, a.x - a.half - from));
    }
    // Three of them, or a really narrow picture: laid side by side in their order, smaller if that's what it takes.
    const rows = [];
    for (const b of shown) { const r = rows.find((r) => Math.abs(r[0].y - b.y) < Math.min(r[0].tall, b.tall)); if (r) r.push(b); else rows.push([b]); }
    for (const r of rows) {
      if (!r.some((b, i) => i && b.x - r[i - 1].x < b.half + r[i - 1].half)) continue;
      const gap = 6, fits = Math.min(1, Math.max(0.6, (to - from - gap * (r.length - 1)) / r.reduce((sum, b) => sum + b.half * 2, 0)));
      const whole = r.reduce((sum, b) => sum + b.half * 2 * fits, gap * (r.length - 1)), middle = (r[0].x + r.at(-1).x) / 2;
      let x = Math.max(from, Math.min(to - whole, middle - whole / 2));
      for (const b of r) { b.half *= fits; b.x = x + b.half; x += b.half * 2 + gap; b.b.style.setProperty("--at", String(at * fits)); }
    }
    // One above another: spread down the picture, or a tap lands on the wrong one.
    const stacks = [];
    for (const b of [...shown].sort((a, b) => a.y - b.y)) { const c = stacks.find((c) => Math.abs(c.at(-1).x - b.x) < c.at(-1).half + b.half && b.y - c.at(-1).y < (c.at(-1).tall + b.tall) * 1.6); if (c) c.push(b); else stacks.push([b]); }
    for (const c of stacks) {
      if (!c.some((b, i) => i && b.y - c[i - 1].y < b.tall + c[i - 1].tall)) continue;
      // The first stays where it is, so nothing lands on the words over it; the rest follow down, a little smaller if short of room.
      const gap = 5, all = c.reduce((sum, b) => sum + b.tall * 2, 0), fits = Math.min(1, Math.max(0.82, (c.at(-1).y - c[0].y + c[0].tall + c.at(-1).tall - gap * (c.length - 1)) / all));
      let y = Math.max(top, Math.min(top + H * k - all * fits - gap * (c.length - 1), c[0].y - c[0].tall * fits));
      for (const b of c) { b.tall *= fits; b.y = y + b.tall; y += b.tall * 2 + gap; b.b.style.setProperty("--at", String(Number(b.b.style.getPropertyValue("--at")) * fits)); }
    }
    // A button keeps its size while a phone's picture shrinks under it: off any words it has come to cover, if there's room close by.
    if (phone()) {
      const side = to;
      const boxOf = (e) => e.getBoundingClientRect();
      const words = [...svg.querySelectorAll("text")].filter((t) => t.textContent.trim() && shownIn(t)).slice(0, 80).map(boxOf);
      // Shapes count for less, and a backdrop or the card it sits on for nothing.
      const things = [...svg.querySelectorAll("rect,circle")].filter((e) => !e.closest("defs,clipPath,[data-boxed]") && !e.dataset.glow && shownIn(e)).slice(0, 300).map(boxOf).filter((r) => r.width * r.height < 0.3 * W * H * k * k);
      const share = (b, x, y, r, trim) => Math.max(0, Math.min(x + b.half, r.right) - Math.max(x - b.half, r.left)) * Math.max(0, Math.min(y + b.tall, r.bottom - trim) - Math.max(y - b.tall, r.top + trim));
      const over = (b, x, y) => {
        let all = 0;
        for (const w of words) all += share(b, x, y, w, 2);
        for (const r of things) if (!(r.left <= b.x - b.half && r.right >= b.x + b.half && r.top <= b.y && r.bottom >= b.y)) all += share(b, x, y, r, 0) * 0.4;
        return all;
      };
      const beside = (b, x, y) => shown.every((o) => o === b || Math.abs(o.x - x) >= o.half + b.half + 3 || Math.abs(o.y - y) >= o.tall + b.tall + 3);
      for (const b of shown) {
        let best = over(b, b.x, b.y), at;
        if (!best) continue;
        for (const far of [5, 10, 15, 20, 26, 34, 44, 56]) for (const [dx, dy] of [[0, far], [0, -far], [far, 0], [-far, 0]]) {
          const [x, y] = [b.x + dx, b.y + dy];
          if (best && x - b.half >= from && x + b.half <= side && y - b.tall >= top && y + b.tall <= top + H * k && beside(b, x, y) && over(b, x, y) < best) { best = over(b, x, y); at = [x, y]; }
        }
        if (at) [b.x, b.y] = at;
      }
    }
    for (const { b, x, y } of boxes) b.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`;
    for (const t of svg.querySelectorAll("text")) tight.add(t);
    snug();
  });
  /** Words made larger for a small window that would run past the picture's edge: only as large as fits. */
  const tight = new Set();
  function snug() {
    if (phone()) {
      // A counter writes its words every frame; its room is looked at a few times a second.
      if (grewAt < 0 || performance.now() - grewAt > 120) { tight.clear(); grow(); }
      return;
    }
    if (small > 1 && tight.size) {
      const { k, left } = stageBox(), right = left + W * k;
      for (const t of tight) {
        if (!t.isConnected) continue;
        const own = t.parentNode.dataset?.boxed ? t.parentNode : t;
        own.style.removeProperty("--small");
        const b = own.getBoundingClientRect();
        const past = Math.max(left + 2 - b.left, b.right - right + 2);
        if (!b.width || past <= 0 || b.left > right || b.right < left) continue;
        const by = t.getAttribute("text-anchor") === "middle" ? past * 2 : past;
        own.style.setProperty("--small", String(Math.max(0.8, (small * (b.width - by)) / b.width)));
      }
    }
    tight.clear();
  }
  /** Each word's own size, before a small window changes it. */
  const sizes = new WeakMap();
  /** How much larger each is drawn now, and since when there's been room for more. */
  const grown = new WeakMap();
  /** On a phone, words are drawn this big if there's room, in CSS pixels. */
  const READABLE = 10.5;
  let grewAt = -1e9;
  /** Outlines (a coil, a rail) are walls for words only while they stand still: a turning spoke or a growing curve isn't. */
  const stoodAt = new WeakMap();
  function still(e) {
    const b = e.getBoundingClientRect(), at = [b.left, b.top, b.width, b.height].map(Math.round).join(), was = stoodAt.get(e);
    if (was?.at === at) return grewAt - was.since > 900;
    stoodAt.set(e, { at, since: grewAt });
    return false;
  }
  const phone = () => !checking && small > 1 && stageBox().k * 13 * small < READABLE;
  /**
   * On a phone a wide picture is under half its size. Each word grows until it can be read or is about to
   * touch another word, a shape beside it, the side of the shape it's in, or the picture's edge.
   */
  const grow = polish(function grow() {
    grewAt = performance.now();
    const { k, left, top } = stageBox();
    if (!phone()) return;
    const edge = [left + 2, top + 1, left + W * k - 2, top + H * k - 1];
    const boxOf = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const words = [];
    for (const t of svg.querySelectorAll("text")) {
      const size = sizes.get(t);
      if (!size || !t.textContent.trim() || !shownIn(t)) continue;
      const own = t.parentNode.dataset?.boxed ? t.parentNode : t;
      const { by: now = Number(own.style.getPropertyValue("--small")) || small, dx = 0, dy = 0 } = grown.get(own) ?? {};
      const b = boxOf(own), w = (b[2] - b[0]) / now, h = (b[3] - b[1]) / now;
      // Turned on its side, or off the picture: left as it is.
      if (!(w > 0) || h > size * k * 2.6 || b[0] > edge[2] || b[2] < edge[0]) continue;
      const anchor = own === t ? t.getAttribute("text-anchor") : "middle", y = (b[1] + b[3]) / 2 - dy;
      const x = (anchor === "end" ? b[2] : anchor === "middle" ? (b[0] + b[2]) / 2 : b[0]) - dx;
      // Letters don't fill their line: two rows may come that much closer.
      const tall = own === t ? h * 0.38 : h / 2;
      const at = (by, dx = 0, dy = 0) => { const ww = w * by, x1 = x + dx - (anchor === "end" ? ww : anchor === "middle" ? ww / 2 : 0); return [x1, y + dy - tall * by, x1 + ww, y + dy + tall * by]; };
      words.push({ own, at, by: 1, dx: 0, dy: 0, was: [dx, dy], most: Math.max(small, Math.min(2.4, READABLE / (size * k))), h: h * 1.3, like: `${size}|${t.style.fontWeight}|${anchor}`, inside: [], beside: [], apart: [], x, y });
    }
    if (!words.length || words.length > 120) return;
    const meets = (a, b, gap = 0) => a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] && b[1] < a[3];
    const holds = (a, b) => a[0] <= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] >= b[3];
    // What a word may not grow over: filled shapes, buttons, and the short lines and arrows of a legend. Long lines pass behind words.
    const shapes = [...svg.querySelectorAll("rect,circle,path,line")].slice(0, 700).filter((e) => !e.closest("defs,clipPath,[data-boxed]") && !e.dataset.glow && (e.tagName === "line" || (e.style.fill !== "none" && e.style.fill !== "") || (e.style.stroke !== "none" && parseFloat(e.style.strokeWidth) >= 3 && still(e))) && shownIn(e));
    // An open curve is where its line runs, not the whole box around it.
    const along = (e) => {
      const b = boxOf(e);
      if (e.tagName !== "path" || (e.style.fill !== "none" && e.style.fill !== "") || Math.max(b[2] - b[0], b[3] - b[1]) < 45) return [[e, b]];
      const long = e.getTotalLength(), m = e.getScreenCTM(), n = Math.min(24, Math.ceil((long * k) / 14));
      if (!long || !m) return [];
      const at = Array.from({ length: n + 1 }, (_, i) => { const p = e.getPointAtLength((long * i) / n).matrixTransform(m); return [p.x, p.y]; });
      return at.slice(1).map((p, i) => [e, [Math.min(p[0], at[i][0]) - 1, Math.min(p[1], at[i][1]) - 1, Math.max(p[0], at[i][0]) + 1, Math.max(p[1], at[i][1]) + 1]]);
    };
    for (const [e, b] of [...shapes.flatMap(along), ...[...over.children].filter((e) => !e.hidden).map((e) => [e, boxOf(e)])]) {
      const across = Math.max(b[2] - b[0], b[3] - b[1]);
      if (e.tagName === "line") { if (across > 45) continue; b[1] -= 1; b[3] += 1; }
      const vast = (b[2] - b[0]) * (b[3] - b[1]) > 0.5 * W * H * k * k;
      for (const w of words) {
        const here = w.at(1);
        // A legend's words stay on the row of their line or dot.
        if (across < 45 && b[2] <= here[0] && here[0] - b[2] < 14 && b[1] < here[3] && here[1] < b[3]) { w.h = 0; w.key = true; }
        // Touching it by a letter as drawn, it still has to come off it.
        if (!meets(here, b) || (e.style.fill === "none" && Math.min(here[2] - b[0], b[2] - here[0]) < (here[2] - here[0]) * 0.2)) w.beside.push(b);
        else if (!vast && (e.tagName === "rect" || e.tagName === "circle") && holds(b, w.at(1))) w.inside.push(b);
      }
    }
    // A number centred on its tick, or a row of centred names, says where it is: it isn't moved sideways off that.
    for (const w of words) {
      const kin = words.filter((o) => o !== w && o.like === w.like), row = kin.filter((o) => Math.abs(o.y - w.y) < 1.5).length, col = kin.filter((o) => Math.abs(o.x - w.x) < 1.5).length;
      w.fixed = col > 0 || (w.like.endsWith("|middle") && (/^[−-]?[\d.,]+\s?\S{0,5}$/.test(w.own.textContent.trim()) || row > 1));
      // Nor does one word of a row hop off its line.
      if (row || words.some((o) => o !== w && Math.abs(o.y - w.y) < 1.5 && Math.max(o.at(1)[0] - w.at(1)[2], w.at(1)[0] - o.at(1)[2]) < 40)) w.h = 0;
    }
    for (const w of words) w.apart = words.filter((o) => o !== w && !meets(w.at(1), o.at(1)));
    const clear = (w, by, dx, dy) => {
      const b = w.at(by, dx, dy);
      return holds(edge, b) && w.inside.every((s) => holds(s, [b[0] - 1, b[1], b[2] + 1, b[3]])) && !w.beside.some((s) => meets(b, s, 2)) && !w.apart.some((o) => meets(b, o.at(o.by, o.dx, o.dy), 3));
    };
    /** Where it could stand at this size: where it is, or a nudge away. */
    const spot = (w, by) => {
      if (clear(w, by, w.dx, w.dy)) return [w.dx, w.dy];
      if (clear(w, by, ...w.was)) return w.was;
      for (const far of [3, 6, 10, 15]) for (const [dx, dy] of [[-far, 0], [far, 0], [0, -far], [0, far]]) if (Math.abs(dy) <= w.h && !(dx && w.fixed) && clear(w, by, dx, dy)) return [dx, dy];
    };
    // All a little at a time, so neighbours share the room between them.
    for (let going = true; going; ) {
      going = false;
      for (const w of words) if (w.by < w.most && !w.stuck) {
        const next = Math.min(w.most, w.by * 1.06), to = spot(w, next);
        if (to) { w.by = next; [w.dx, w.dy] = to; going = true; } else w.stuck = true;
      }
    }
    // No room at all: a little larger regardless, unless that runs off the picture.
    for (const w of words) if (w.by < small) {
      const b = w.at(small), past = Math.max(edge[0] - b[0], b[2] - edge[2], 0);
      if (!past && !w.beside.some((s) => meets(b, s)) && !w.apart.some((o) => meets(b, o.at(o.by, o.dx, o.dy)))) Object.assign(w, { by: small, dx: 0, dy: 0 });
    }
    // Words of a kind stay the same size where that costs little: a scale's numbers, a row of names.
    const kinds = new Map();
    for (const w of words) kinds.set(w.like, Math.min(kinds.get(w.like) ?? 9, w.by));
    for (const w of words) if (kinds.get(w.like) >= w.by * 0.82) w.by = kinds.get(w.like);
    // A legend's last entry has all the room to its right: it doesn't outgrow the others.
    for (const w of words) if (w.key) for (const o of words) if (o.key && o !== w && o.like === w.like && Math.abs(o.y - w.y) < 1.5) w.by = Math.min(w.by, o.by * 1.2);
    // Settled, a word that fits where it was drawn goes back there.
    for (const w of words) if ((w.dx || w.dy) && clear(w, w.by, 0, 0)) w.dx = w.dy = 0;
    for (const w of words) {
      const { own, by, dx, dy } = w;
      const was = grown.get(own);
      // Smaller at once, before anything touches; larger only when the room has lasted, so moving names don't pulse.
      if (was && (by > was.by * 1.08 || ((dx !== was.dx || dy !== was.dy) && clear(w, was.by, was.dx, was.dy)))) { if (!was.room) { was.room = grewAt; continue; } if (grewAt - was.room < 1200) continue; }
      else if (was && by > was.by * 0.97 && dx === was.dx && dy === was.dy) { was.room = 0; continue; }
      grown.set(own, { by, dx, dy, room: 0 });
      own.style.setProperty("--small", by.toFixed(3));
      own.style.translate = dx || dy ? `${f1(dx / k)}px ${f1(dy / k)}px` : "";
    }
  });
  const over = document.getElementById("over");
  const resized = new ResizeObserver(() => realFrame(fit));
  resized.observe(svg);
  const row = document.getElementById("row");
  // Measured where it ends up, not on its way there.
  if (checking) document.head.append(Object.assign(document.createElement("style"), { textContent: "* { transition: none !important; }" }));
  // The picture is centred with its buttons: when they take another line it moves without changing size.
  resized.observe(row);
  // Its words may take one line now and three after a press. Once it has grown it stays, so the picture doesn't hop with every sentence.
  let tall = 0;
  new ResizeObserver(() => realFrame(() => {
    if (row.classList.contains("toured")) return;
    const h = row.offsetHeight;
    if (h > tall && h < 110) row.style.minHeight = `${(tall = h)}px`;
  })).observe(row);
  const relax = () => { tall = 0; row.style.minHeight = ""; };
  addEventListener("resize", relax);
  const say = document.getElementById("say");

  // ---- drawing ----
  const f1 = (n) => Math.round(n * 100) / 100;
  const num = (props, key, fallback = 0) => {
    const v = props[key] ?? fallback;
    if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${key} should be a finite number, got ${v}`);
    return v;
  };
  const attr = (el, values) => { for (const k in values) el.setAttribute(k, values[k]); };
  const pathOf = (p) => {
    if (typeof p.d === "string") return p.d;
    const pts = p.points ?? [];
    let out = "";
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`points[${i}] isn't a pair of finite numbers`);
      out += (i ? "L" : "M") + f1(x) + " " + f1(y);
    }
    if (p.smooth && pts.length > 2) return smooth(pts, p.closed);
    return out + (p.closed && pts.length ? "Z" : "");
  };
  /**
   * "ink" is the colour of words, so it turns pale at night. Drawn on a real thing it means its dark parts
   * (eyes, a mouth, a keyhole), which stay dark whatever the window's colours.
   */
  const DARK = "oklch(0.25 0.01 270)";
  const bodied = new Set();
  const inked = new WeakSet();
  /** Something in the window's own colours lies between them (a slot cut in a lock's casing): it's dark at night, and dark on it can't be seen. */
  const papered = (body, el, mid) => [...svg.querySelectorAll("rect,circle,path")].some((e) => {
    if (!/--exa-(stock|surface|raised|grid|[\w-]*soft)\)/.test(e.style.fill) || !shownIn(e)) return false;
    if (!(body.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) || !(e.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
    const m = e.getScreenCTM();
    return !!m && e.isPointInFill(mid.matrixTransform(m.inverse()));
  });
  function onBody(el) {
    const m = el.getScreenCTM?.();
    if (!m || !bodied.size) return false;
    const b = el.getBBox();
    const mid = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(m);
    for (const body of bodied) {
      if (!body.isConnected) { bodied.delete(body); continue; }
      const back = body.getScreenCTM();
      // An outline or an arch that goes round it isn't on it.
      if (el.style.fill === "none") { const [a, c] = [el.getBoundingClientRect(), body.getBoundingClientRect()]; if (a.width > c.width || a.height > c.height) continue; }
      if (body !== el && back && body.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && body.isPointInFill(mid.matrixTransform(back.inverse()))) return !papered(body, el, mid);
    }
    return false;
  }
  const lit = new WeakMap();
  let bodies = 0;
  /** A real thing with some body: light from the upper left and a darker edge, all from its one colour. */
  function solid(el, css) {
    let own = lit.get(el);
    if (!own) {
      const round = el.tagName === "circle";
      const g = document.createElementNS(NS, round ? "radialGradient" : "linearGradient");
      g.id = "solid" + bodies++;
      for (const [k, v] of Object.entries(round ? { cx: 0.36, cy: 0.32, r: 0.75 } : { x1: 0.2, y1: 0, x2: 0.35, y2: 1 })) g.setAttribute(k, v);
      const stops = [0, 0.45, 1].map((at) => { const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", at); g.append(s); return s; });
      defs().append(g);
      lit.set(el, (own = { g, stops }));
    }
    if (own.css !== css) {
      own.css = css;
      [0.09, 0, -0.1].forEach((by, i) => { own.stops[i].style.stopColor = by ? `oklch(from ${css} calc(l + ${by}) c h)` : css; });
    }
    return `url(#${own.g.id})`;
  }
  /** Given only an edge, it's a ring or a frame round something: it mustn't hide what's inside. */
  const outlined = (p) => p.stroke !== undefined && p.fill === undefined && !p.solid;
  /** A big ink shape is a dark thing (a new moon, a night sky), not lettering: at night it stays dark, with an edge to find it by. */
  const bulk = (el, p) => {
    if (p.fill !== "ink") return false;
    if (el.tagName === "circle") return p.r >= 18;
    if (el.tagName === "rect") return p.w >= 120 && p.h >= 80;
    if (!Array.isArray(p.points)) return false;
    const across = (i) => { const all = p.points.map((q) => q[i]); return Math.max(...all) - Math.min(...all); };
    return across(0) >= 44 && across(1) >= 44;
  };
  const EDGE = `color-mix(in oklab, var(--exa-text) 40%, ${DARK})`;
  function shaped(el, p, { fill, stroke, width }) {
    const big = bulk(el, p);
    // Black on the dark panel is lost without an edge; on the light one the edge is as dark as it is.
    if ((big || p.fill === "black") && p.stroke === undefined) stroke = new Colour(EDGE);
    const dark = (c) => (c === "ink" && (big || inked.has(el)) ? new Colour(DARK) : c);
    const flat = paint(dark(p.fill ?? fill));
    const body = p.solid && flat !== "none" && !flat.startsWith("url");
    el.style.fill = body ? solid(el, flat) : flat;
    el.style.stroke = body && p.stroke === undefined ? `oklch(from ${flat} calc(l - 0.2) c h)` : paint(dark(p.stroke ?? stroke));
    if (body) bodied.add(el);
    el.style.strokeWidth = p.width ?? (body && p.stroke === undefined ? 1.5 : width) ?? 2;
    el.style.strokeDasharray = p.dash ? (p.dash === true ? "5 5" : p.dash) : "";
    el.style.strokeLinecap = p.dash ? "butt" : "round";
    el.style.strokeLinejoin = "round";
  }
  /** 0.30000000000000004 is never what the author meant to show, nor is "a 8 s gap" once the number has moved. */
  const tidy = (text) => String(text ?? "").replace(/\d+\.\d{7,}(?!\d)/g, (n) => String(Math.abs(n) >= 1 ? Math.round(n * 100) / 100 : Number(Number(n).toPrecision(2)))).replace(/((?:^|[.!?…] )A|(?:^|\s)a) (?=8|1[18](?![\d,]))/g, "$1n ");
  // (Two spaces or more are meant: the page would run them into one.)
  const write = (el, text) => { const said = tidy(text).replace(/ {2,}/g, (gap) => "\u00a0".repeat(gap.length)); if (el.textContent !== said) { el.textContent = said; if (small > 1) tight.add(el); } };
  /** About how wide words are, without waiting for layout. */
  const wide = (text, size) => String(text ?? "").length * size * 0.58;
  /** A curve through every point, without overshooting much. */
  const smooth = (pts, closed) => {
    const at = (i) => (closed ? pts[(i + pts.length) % pts.length] : pts[Math.min(pts.length - 1, Math.max(0, i))]);
    let out = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      out += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (d[0] - b[0]) / 6)} ${f1(c[1] - (d[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
    }
    return out + (closed ? "Z" : "");
  };
  /** Pale words on a dark drawing would smear into a pale halo, so they go without. */
  const pale = new Map();
  function halo(el, css) {
    if (!pale.has(css)) pale.set(css, Math.abs(brightness(css) - brightness("var(--exa-stock)")) < 0.45);
    el.style.stroke = pale.get(css) ? "none" : "var(--exa-stock)";
  }
  /** Plain words that had to change ink to show on what they're drawn on. */
  const reinked = new WeakMap();
  const PALE = "oklch(0.97 0.003 270)";
  /** Looks again at what a word is on: the scene has just drawn it, it moved, or night fell. */
  function seat(part) {
    const { el, props } = part;
    if (!el.isConnected || (props.halo === false && !part.seated)) return;
    if (part.seated) delete props.halo;
    reinked.delete(el);
    delete el.dataset.halo;
    part.set({});
    part.seated = plated(el);
    if (!part.seated) return;
    if (!PLAIN.has(props.tone ?? props.fill ?? "text")) reinked.delete(el);
    props.halo = false;
    part.set({});
  }
  const PLAIN = new Set(["text", "ink", "muted", "white", "black"]);
  /** On a card or sign with a colour of its own the panel's halo would smear: those words go without. */
  const plated = (el) => {
    const m = el.getScreenCTM?.(), b = el.getBBox?.();
    if (!m || !b?.width) return false;
    const mid = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(m);
    let top;
    for (const e of svg.querySelectorAll("rect,circle,path")) {
      if (!(e.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) || !e.style.fill || e.style.fill === "none" || Number(e.style.opacity || 1) < 0.9 || !shownIn(e)) continue;
      const back = e.getScreenCTM();
      if (back && e.isPointInFill(mid.matrixTransform(back.inverse()))) top = e;
    }
    if (!top) return false;
    // A shaded card is as light as each of its stops.
    const shade = /url\(["']?#([^"')]+)/.exec(top.style.fill)?.[1];
    const cards = shade ? [...(document.getElementById(shade)?.querySelectorAll("stop") ?? [])].map((e) => brightness(getComputedStyle(e).stopColor)) : [brightness(top.style.fill)];
    const words = brightness(el.style.fill), paper = brightness("var(--exa-stock)");
    // Night turned the words pale on a ball that stays white, or day dark on a black one: they take the other ink.
    if (cards.length && cards.every((c) => Math.abs(c - paper) > 0.45 && Math.abs(words - c) < 0.25)) reinked.set(el, words > 0.5 ? DARK : PALE);
    // On a mid grey it only smudges words that already stand out from the card.
    return cards.length > 0 && cards.every((c) => (!shade && Math.abs(c - paper) > 0.45) || (Math.abs(c - paper) > 0.2 && Math.abs(words - c) > 0.3));
  };
  /** Words on a coloured pill: white, or dark on one too pale for white (ink at night, yellow). */
  const papery = new Map();
  function onPill(css) {
    if (!papery.has(css)) papery.set(css, !css.startsWith("url") && brightness(css) > 0.66);
    return papery.get(css) ? DARK : "var(--exa-on-accent)";
  }
  const kids = (el, ...tags) => { if (!el.firstChild) el.append(...tags.map((t) => document.createElementNS(NS, t))); return el.children; };
  function label(el, text, x, y, size, weight, fill) {
    attr(el, { x: f1(x), y: f1(y), "text-anchor": "middle", "dominant-baseline": "central" });
    Object.assign(el.style, { fontSize: `calc(${size}px * var(--small, 1))`, fontWeight: weight, fill, stroke: "none" });
    sizes.set(el, size);
    write(el, text);
  }
  /** A car from the side, wheels on the ground at its x, y: they turn as it goes along. */
  function sideCar(el, p) {
    const [body, glass, post, back, front] = kids(el, "path", "path", "line", "g", "g");
    const [x, y, s] = [num(p, "x"), num(p, "y"), num(p, "size", 60) / 60];
    const at = (d) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${f1(x + a * s)} ${f1(y + b * s)}`);
    attr(body, { d: at("M-30 -7L-30 -13Q-30 -16 -26 -16.5L-20 -17Q-15 -26 -8 -26L4 -26Q10 -26 16 -17.5L25 -15.5Q30 -14.5 30 -10L30 -7Q30 -5 28 -5L-28 -5Q-30 -5 -30 -7Z") });
    shaped(body, p, { fill: "muted", stroke: /^(white|silver|surface)$/.test(p.fill) ? "muted" : "none", width: 1.25 });
    attr(glass, { d: at("M-15.5 -17Q-12 -23.5 -7.5 -23.5L3.5 -23.5Q7.5 -23.5 12 -17Z") });
    glass.style.fill = "var(--exa-stock)"; glass.style.opacity = 0.8;
    attr(post, { x1: f1(x - 2 * s), y1: f1(y - 23.5 * s), x2: f1(x - 2 * s), y2: f1(y - 17 * s) });
    post.style.stroke = body.style.fill; post.style.strokeWidth = 2 * s;
    for (const [wheel, across] of [[back, -17], [front, 17]]) {
      const [tyre, hub, a, b] = kids(wheel, "circle", "circle", "line", "line"), r = 6.5 * s, cx = x + across * s, cy = y - r;
      attr(tyre, { cx: f1(cx), cy: f1(cy), r: f1(r) });
      attr(hub, { cx: f1(cx), cy: f1(cy), r: f1(r * 0.55) });
      tyre.style.fill = paint("black"); hub.style.fill = paint("silver");
      [a, b].forEach((l, i) => {
        const turn = x / r + (i * Math.PI) / 2, [c, d] = [Math.cos(turn) * r * 0.5, Math.sin(turn) * r * 0.5];
        attr(l, { x1: f1(cx - c), y1: f1(cy - d), x2: f1(cx + c), y2: f1(cy + d) });
        l.style.stroke = paint("black"); l.style.strokeWidth = f1(1.2 * s);
      });
    }
  }
  const KINDS = {
    rect: ["rect", (el, p) => { attr(el, { x: num(p, "x"), y: num(p, "y"), width: Math.max(0, num(p, "w", 10)), height: Math.max(0, num(p, "h", 10)), rx: p.r ?? 4 }); shaped(el, p, { fill: outlined(p) ? "none" : "muted" }); }],
    circle: ["circle", (el, p) => { attr(el, { cx: f1(num(p, "x")), cy: f1(num(p, "y")), r: Math.max(0, num(p, "r", 6)) }); shaped(el, p, { fill: outlined(p) ? "none" : "muted" }); }],
    line: ["line", (el, p) => { attr(el, { x1: f1(num(p, "x1")), y1: f1(num(p, "y1")), x2: f1(num(p, "x2")), y2: f1(num(p, "y2")) }); shaped(el, p, { stroke: p.tone ?? "ink" }); }],
    path: ["path", (el, p) => { attr(el, { d: pathOf(p) }); shaped(el, p, { stroke: p.fill && p.stroke === undefined ? "none" : p.tone ?? "ink" }); }],
    group: ["g", () => {}],
    // Light, heat, a spark: strongest in the middle, gone at the edge.
    glow: ["circle", (el, p) => {
      const c = paint(p.fill ?? "yellow");
      if (el.dataset.c !== c) {
        el.dataset.c = c;
        const id = "glow" + c.replace(/[^\w]/g, "");
        if (!document.getElementById(id)) {
          const g = document.createElementNS(NS, "radialGradient");
          g.id = id;
          for (const [at, o] of [[0, 0.9], [0.35, 0.45], [1, 0]]) { const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", at); s.style.stopColor = c; s.style.stopOpacity = o; g.append(s); }
          defs().append(g);
        }
        el.style.fill = `url(#${id})`;
        el.style.pointerEvents = "none";
      }
      attr(el, { cx: f1(num(p, "x")), cy: f1(num(p, "y")), r: Math.max(0, num(p, "r", 30)) });
      el.dataset.glow = "1";
    }],
    text: ["text", (el, p) => {
      attr(el, { x: f1(num(p, "x")), y: f1(num(p, "y")), "text-anchor": { center: "middle", middle: "middle", right: "end", end: "end" }[p.align ?? p.anchor] ?? "start", "dominant-baseline": "central" });
      const size = Math.min(30, Math.max(11, p.size ?? 13));
      el.style.fontSize = `calc(${size}px * var(--small, 1))`;
      sizes.set(el, size);
      el.style.fontWeight = p.bold ? 700 : size > 18 ? 700 : 500;
      el.style.fill = reinked.get(el) ?? paint(p.tone ?? p.fill ?? "text");
      // A halo in the panel's colour keeps a label readable where it crosses a line.
      const css = el.style.fill;
      if (p.halo === false || p.on) { el.style.stroke = "none"; el.dataset.halo = "off"; }
      else if (el.dataset.halo !== css) { el.dataset.halo = css; halo(el, css); }
      write(el, p.text);
    }],
    tag: ["g", (el, p) => {
      const [box, words] = kids(el, "rect", "text");
      el.dataset.boxed = "1";
      const size = Math.min(20, Math.max(11, p.size ?? 13));
      const h = size * 1.75;
      // A number is a round badge; words are a pill.
      const w = String(p.text ?? "").length <= 2 ? h : wide(p.text, size) + size * 1.3;
      attr(box, { x: f1(num(p, "x") - w / 2), y: f1(num(p, "y") - h / 2), width: f1(w), height: h, rx: h / 2 });
      const css = paint(p.fill ?? p.tone ?? "accent");
      box.style.fill = css;
      // The pill grows with its words where a narrow window enlarges them.
      Object.assign(box.style, { transformOrigin: `${f1(num(p, "x"))}px ${f1(num(p, "y"))}px`, transform: "scale(var(--small, 1))" });
      words.dataset.pill = css;
      label(words, p.text, p.x, p.y, size, 700, onPill(css));
    }],
    card: ["g", (el, p) => {
      const [box, title, more] = kids(el, "rect", "text", "text");
      const w = Math.max(p.w ?? 76, wide(p.title, 13) + 18, wide(p.text, 11.5) + 18);
      const h = p.h ?? (p.text === undefined ? 32 : 44);
      const [x, y] = [num(p, "x"), num(p, "y")];
      attr(box, { x: f1(x - w / 2), y: f1(y - h / 2), width: f1(w), height: h, rx: 10 });
      shaped(box, p, { fill: "surface", stroke: p.tone ?? "axis", width: p.tone ? 2 : 1.25 });
      label(title, p.title, x, p.text === undefined ? y : y - 8, 13, 700, "var(--exa-text)");
      label(more, p.text, x, y + 9, 11.5, 500, "var(--exa-muted)");
    }],
    person: ["g", (el, p) => {
      const [body, head] = kids(el, "path", "circle");
      const [x, y, s] = [num(p, "x"), num(p, "y"), num(p, "size", 28) / 28];
      attr(head, { cx: f1(x), cy: f1(y - 7.5 * s), r: f1(5.6 * s) });
      attr(body, { d: `M${f1(x - 9.5 * s)} ${f1(y + 13 * s)}v${f1(-4.5 * s)}a${f1(9.5 * s)} ${f1(8.5 * s)} 0 0 1 ${f1(19 * s)} 0v${f1(4.5 * s)}q0 ${f1(1.5 * s)} ${f1(-1.5 * s)} ${f1(1.5 * s)}h${f1(-16 * s)}q${f1(-1.5 * s)} 0 ${f1(-1.5 * s)} ${f1(-1.5 * s)}z` });
      for (const e of [body, head]) shaped(e, p, { fill: "muted", stroke: "none", width: 1.5 });
    }],
    car: ["g", (el, p) => {
      if (p.side) return sideCar(el, p);
      const [body, front, back] = kids(el, "rect", "rect", "rect");
      const [x, y, s] = [num(p, "x"), num(p, "y"), num(p, "size", 24) / 24];
      attr(body, { x: f1(x - 12 * s), y: f1(y - 6.5 * s), width: 24 * s, height: 13 * s, rx: 4 * s });
      shaped(body, p, { fill: "muted", stroke: "none", width: 1.5 });
      attr(front, { x: f1(x + 2.5 * s), y: f1(y - 4.6 * s), width: 4 * s, height: 9.2 * s, rx: 1.6 * s });
      attr(back, { x: f1(x - 8.5 * s), y: f1(y - 4.2 * s), width: 2.6 * s, height: 8.4 * s, rx: 1.2 * s });
      for (const e of [front, back]) { e.style.fill = "var(--exa-stock)"; e.style.opacity = 0.75; }
    }],
    arrow: ["g", (el, p) => {
      const [x1, y1, x2, y2] = [num(p, "x1"), num(p, "y1"), num(p, "x2"), num(p, "y2")];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const w = p.width ?? 2.5;
      if (!el.firstChild) el.append(document.createElementNS(NS, "line"), document.createElementNS(NS, "path"));
      const [line, tip] = el.children;
      el.style.visibility = len < 3 ? "hidden" : "";
      const head = Math.min(Math.max(9, w * 3.2), len * 0.6);
      const [ux, uy] = len ? [(x2 - x1) / len, (y2 - y1) / len] : [1, 0];
      const [bx, by] = [x2 - ux * head, y2 - uy * head];
      attr(line, { x1: f1(x1), y1: f1(y1), x2: f1(bx), y2: f1(by) });
      attr(tip, { d: `M${f1(x2)} ${f1(y2)}L${f1(bx - uy * head * 0.55)} ${f1(by + ux * head * 0.55)}L${f1(bx + uy * head * 0.55)} ${f1(by - ux * head * 0.55)}Z` });
      const c = paint(p.tone ?? p.stroke ?? "ink");
      line.style.stroke = c; line.style.strokeWidth = w; line.style.strokeLinecap = "round";
      line.style.strokeDasharray = p.dash ? "5 5" : "";
      tip.style.fill = c;
    }],
  };

  /** Words the scene wrote, to look at again when the colours change. */
  const words = new Set();
  const targets = [];
  /** Parts with a click, for the check to try. */
  const taps = [];
  /** And parts to drag. */
  const grabs = [];
  class Part {
    /** Where it is now: what an author reaches for first. */
    get x() { return this.props.x ?? 0; }
    get y() { return this.props.y ?? 0; }
    get rotate() { return this.props.rotate ?? 0; }
    constructor(kind, props) {
      const [tag] = KINDS[kind];
      this.kind = kind;
      this.props = {};
      this.el = document.createElementNS(NS, tag);
      const { in: into, ...rest } = props ?? {};
      (into ? into.el : svg).appendChild(this.el);
      this.set(rest);
      // Once the scene has drawn what it's on and been laid out.
      // (Not while checking: it lands a frame sooner or later, and two runs alike must read alike.)
      if (!checking && kind === "text" && rest.halo === undefined) { words.add(this); realFrame(() => seat(this)); }
      if (["circle", "rect", "path", "line"].includes(kind) && [rest.fill, rest.stroke, rest.tone].includes("ink")) realFrame(() => { if (onBody(this.el)) { inked.add(this.el); this.set({}); } });
    }
    /** Changes any of its properties; the rest stay. */
    set(props) {
      if (watching) placed(this, props);
      if (reinked.has(this.el) && ((props.x ?? this.props.x) !== this.props.x || (props.y ?? this.props.y) !== this.props.y)) realFrame(() => seat(this));
      Object.assign(this.props, props);
      const p = this.props;
      KINDS[this.kind][1](this.el, p);
      if (p.opacity !== undefined) this.el.style.opacity = p.opacity;
      if (this.kind === "group") this.el.setAttribute("transform", `translate(${f1(num(p, "x"))} ${f1(num(p, "y"))}) rotate(${f1(num(p, "rotate"))}) scale(${p.scale ?? 1})`);
      else if (p.rotate !== undefined) this.el.setAttribute("transform", `rotate(${f1(p.rotate)} ${p.x ?? 0} ${p.y ?? 0})`);
      if (this.kind === "path" && p.rotate === undefined && (p.x || p.y)) fixes.add("A path was given x or y, which does nothing: draw it around 0,0 inside a exa.group and move the group");
      if (this.hit) this.#follow();
      return this;
    }
    /** A figure stands on its x, y; the rest are centred there. */
    #follow() { attr(this.hit, { cx: f1(this.props.x), cy: f1(this.props.y - (this.kind === "figure" ? (this.props.size ?? 120) * 0.5 : 0)) }); }
    show(on = true) { this.el.style.display = on ? "" : "none"; if (this.hit) this.hit.style.display = on ? "" : "none"; return this; }
    front() {
      const last = this.hit ?? this.el, on = this.el.parentNode;
      // Moving a part the learner has hold of lets go of it: the others go behind it instead.
      if (this.held) while (last.nextSibling) on.insertBefore(last.nextSibling, this.el);
      else on.append(this.el, ...(this.hit ? [this.hit] : []));
      return this;
    }
    remove() { this.el.remove(); this.hit?.remove(); lit.get(this.el)?.g.remove(); lit.delete(this.el); }
    /** Small dots get a finger-sized area to press. */
    #press() {
      if (!this.hit && ((this.kind === "circle" && (this.props.r ?? 6) < 14) || this.kind === "person" || this.kind === "figure" || (this.kind === "car" && (this.props.size ?? 24) < 28))) {
        this.hit = document.createElementNS(NS, "circle");
        if (this.kind === "figure") {
          // Between the legs and beside the arms counts as them too.
          this.hit = document.createElementNS(NS, "ellipse");
          attr(this.hit, { rx: (this.props.size ?? 120) * 0.24, ry: (this.props.size ?? 120) * 0.52, fill: "transparent" });
        }
        // A person is a head and a body with a gap between: the whole of them takes the press.
        else attr(this.hit, { r: this.kind === "person" ? Math.max(14, (this.props.size ?? 28) * 0.55) : 14, fill: "transparent" });
        this.#follow();
        this.el.after(this.hit);
      }
      const el = this.hit ?? this.el;
      el.style.cursor = "pointer";
      targets.push(el);
      // What's only drawn lets a press through to what takes one (frame.ts). A check needs to see everything stacked.
      el.classList.add("hot");
      if (!checking) svg.classList.add("live");
      return el;
    }
    click(fn) {
      const el = this.#press();
      taps.push(el);
      el.addEventListener("click", safely((e) => { const at = point(e); fn(at.x, at.y); post({ type: "record", text: "Clicked in the picture" }); }));
      return this;
    }
    /** move(x, y) while held; end(x, y) on letting go. */
    drag(move, end) {
      const el = this.#press();
      el.style.cursor = "grab";
      el.style.touchAction = "none";
      // Written as (x, y, end) => … it's told of the letting go as well.
      const drop = (x, y) => { if (move.length > 2) move(x, y, true); end?.(x, y); };
      grabs.push({ part: this, el, move: safely((x, y) => move(x, y, false)), end: safely(drop) });
      let held = false, moved = false, from;
      el.addEventListener("pointerdown", (e) => { held = this.held = true; moved = false; from = [e.clientX, e.clientY]; hold(true); addEventListener("pointermove", go); addEventListener("pointerup", up); addEventListener("pointercancel", up); el.style.cursor = "grabbing"; e.preventDefault(); });
      const go = safely((e) => {
        if (!held) return;
        // A press that doesn't go anywhere is no drag: nothing hops to the pointer, and nothing is taken as their answer.
        // Taken hold of only now: caught at the press, a tap on something inside this would never reach it.
        if (!moved && (moved = Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 3)) el.setPointerCapture(e.pointerId);
        if (moved) { const at = point(e); move(at.x, at.y, false); }
      });
      const up = safely((e) => {
        if (!held) return;
        held = this.held = false;
        for (const [k, f] of [["pointermove", go], ["pointerup", up], ["pointercancel", up]]) removeEventListener(k, f);
        hold(false);
        el.style.cursor = "grab";
        if (!moved) return;
        const at = point(e);
        drop(at.x, at.y);
        if (pending.size) for (const [n, v] of pending) post({ type: "set", name: n, value: v, done: true });
        else post({ type: "record", text: "Dragged a part of the picture" });
        pending.clear();
      });
      return this;
    }
  }
  function point(e) {
    const m = svg.getScreenCTM().inverse();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
  }

  // ---- the lesson's values ----
  const values = { ...boot.values };
  const watchers = [];
  /** The watcher running now. One that starts a walkthrough or questions sets the stage: it isn't run again to redraw it. */
  let watcher;
  /** Settings the code has read since this was last cleared. */
  const used = new Set();
  const pending = new Map();
  // A slider the learner moved is theirs: a loop playing it stops moving it until they press something in the picture.
  // Settling it exactly where they nearly put it is fine.
  const theirs = new Map();
  /** They have moved a slider in the window: as good as a press in the picture for letting sound play. */
  let touched = false;
  const lately = new Map();
  /** Settings the learner has changed, here or in the window, for Watch again to put back. */
  const changed = new Set();
  function mine(next) {
    for (const k of Object.keys(next)) if (values[k] !== next[k] && !lately.get(k)?.includes(next[k])) { theirs.set(k, next[k]); changed.add(k); }
  }
  addEventListener("pointerdown", (e) => {
    theirs.clear();
    // Reaching for something in the picture while the walkthrough plays: it hands over there and then.
    if (walk?.on && e.target.closest?.(".hot")) walk.finish();
    acted();
  }, true);
  /** The learner did something in the picture themselves: a goal met before that was met by the scene, not by them. */
  function acted() { if (!walk?.on) post({ type: "acted" }); }
  addEventListener("click", () => theirs.clear(), true);
  function take(next) {
    const changed = Object.keys(next).filter((k) => values[k] !== next[k]);
    if (!changed.length) return;
    Object.assign(values, next);
    for (const w of watchers) if (w.names.some((n) => changed.includes(n))) watch(() => safely(w.fn)(values));
  }
  const known = (name) => {
    if (!(name in values)) throw new Error(`No value "${name}". Declare it in vary. This scene has: ${Object.keys(values).join(", ") || "none"}`);
  };

  const probes = [];
  const guessers = [];
  let guessed = 0;
  function guess(n) { if (n === guessed) return; guessed = n; for (const f of guessers) safely(f)(n); }
  const outs = {};
  let sentAt = -1;
  let later;
  function send() {
    later = undefined;
    sentAt = performance.now();
    post({ type: "out", values: { ...outs } });
  }

  const spread = (seed) => { let s = seed >>> 0; return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); };

  // ---- held controls ----
  const GLYPHS = { left: "M10 3 5 8l5 5", right: "m6 3 5 5-5 5", up: "m3 10 5-5 5 5", down: "m3 6 5 5 5-5", space: "" };
  let pad;
  let said = false;
  function press(k, on) {
    // Taking the controls ends a walkthrough: they're ready.
    if (on && pad?.given.includes(k)) walk?.finish();
    if (!pad?.on || !pad.given.includes(k) || (on && row.classList.contains("wait")) || pad.held.has(k) === on) return;
    if (on) pad.held.add(k); else pad.held.delete(k);
    for (const b of row.querySelectorAll(`[data-key="${k}"]`)) b.classList.toggle("down", on);
    if (!on) return;
    touched = true;
    theirs.clear();
    if (!said) post({ type: "record", text: `Took the controls (${pad.given.map((n) => pad.names[n]).join(", ")})` });
    said = true;
  }
  const letGo = () => { for (const k of [...(pad?.held ?? [])]) press(k, false); };
  function steer(dt) {
    if (!pad) return;
    const to = (a, b) => (pad.held.has(a) ? 1 : 0) - (pad.held.has(b) ? 1 : 0);
    const near = (at, goal) => (Math.abs(goal - at) <= dt * 7 ? goal : at + Math.sign(goal - at) * dt * 7);
    pad.x = near(pad.x, to("right", "left"));
    pad.y = near(pad.y, to("up", "down"));
  }
  function key(k, word) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "key";
    b.dataset.key = k;
    b.dataset.word = word;
    b.setAttribute("aria-label", word);
    b.title = `${word} (${k === "space" ? "space bar" : k + " arrow key"})`;
    if (GLYPHS[k]) b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${GLYPHS[k]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    // Which way is left is plain, unless it does something else here ("Pull string in"); what up and down do isn't.
    if ((k !== "left" && k !== "right") || !/\b(left|right|west|east|back|backwards?|forwards?)\b/i.test(word)) b.append(word);
    b.addEventListener("pointerdown", (e) => { b.setPointerCapture(e.pointerId); press(k, true); });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(end, () => press(k, false));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    return b;
  }
  const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down", Space: "space" };
  for (const [event, on] of [["keydown", true], ["keyup", false]]) addEventListener(event, (e) => {
    const k = KEYS[e.code];
    if (e.target.tagName === "INPUT") return;
    if (!k || !pad?.on || !pad.given.includes(k) || e.metaKey || e.ctrlKey || e.altKey) return;
    // Space still presses an ordinary button that has the focus.
    if (k === "space" && e.target.closest?.("button:not(.key)")) return;
    e.preventDefault();
    press(k, on);
  });
  addEventListener("blur", letGo);
  // Letters typed on the learner's own keyboard, for scenes that take them (exa.typing).
  const typists = [];
  const letter = (key) => (/^[a-z]$/i.test(key) ? key.toUpperCase() : key === "Backspace" ? key : "");
  function typed(key) {
    if (row.classList.contains("wait")) return;
    walk?.finish();
    touched = true;
    for (const f of typists) safely(f)(key);
  }
  addEventListener("keydown", (e) => {
    const key = typists.length && e.target.tagName !== "INPUT" && !e.metaKey && !e.ctrlKey && !e.altKey && letter(e.key);
    if (key) { e.preventDefault(); typed(key); }
  });

  const exa = {
    W, H,
    rect: (p) => new Part("rect", p),
    circle: (p) => new Part("circle", p),
    line: (p) => new Part("line", p),
    path: (p) => new Part("path", p),
    group: (p) => new Part("group", p),
    glow: (p) => new Part("glow", p),
    rgb,
    hsl: (h, s, l) => { const f = (n) => { const k = (n + (((h % 360) + 360) % 360) / 30) % 12; return 255 * (l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return rgb(f(0), f(8), f(4)); },
    light,
    /** Between two colours, t from 0 to 1. */
    mix: (a, b, t) => new Colour(`color-mix(in oklab, ${paint(b)} ${f1(100 * Math.min(1, Math.max(0, t)))}%, ${paint(a)})`),
    down: (...colours) => ({ down: colours.flat() }),
    arrow: (p) => new Part("arrow", p),
    tag: (text, p) => new Part("tag", { ...p, text }),
    card: (title, p) => new Part("card", { ...p, title }),
    person: (p) => new Part("person", p),
    car: (p) => new Part("car", p),
    part: (kind, p) => new Part(kind, p),
    text: (text, p) => new Part("text", typeof text === "object" ? text : { ...p, text }),
    /** Current settings, by name. */
    v: new Proxy(values, { get: (o, k) => (typeof k === "string" ? (known(k), used.add(k), o[k]) : undefined), set: () => { throw new Error("Use exa.set(name, value) to change a setting"); } }),
    /** Runs fn now and on each change: fn(value) for one name, fn({a, b}) for a list. */
    on(name, fn) {
      const names = [name].flat();
      names.forEach(known);
      const w = { names, fn: () => { const was = watcher; watcher = w; try { return Array.isArray(name) ? fn({ ...values }) : fn(values[name]); } finally { watcher = was; } } };
      watchers.push(w);
      watch(() => safely(w.fn)());
    },
    /** fn(n) as the learner taps answer n of the step's question, before they lock it in; 0 for none. */
    guess(fn) { guessers.push(fn); safely(fn)(guessed); },
    /** Moves a slider from inside the picture, e.g. while dragging. */
    set(name, value) {
      known(name);
      if (!Number.isFinite(value)) throw new Error(`exa.set("${name}") needs a finite number`);
      const r = boot.ranges[name];
      if (looping && theirs.has(name) && !(r && Math.abs(value - theirs.get(name)) <= (r.max - r.min) * 0.05)) return;
      const v = r ? Math.min(r.max, Math.max(r.min, r.step ? Number((r.min + Math.round((value - r.min) / r.step) * r.step).toFixed(10)) : value)) : value;
      pending.set(name, v);
      if (holding) changed.add(name);
      lately.set(name, [...(lately.get(name) ?? []).slice(-30), v]);
      take({ [name]: v });
      post({ type: "set", name, value: v, done: false });
    },
    /** Live numbers for the lesson: readouts, goals and text use them. */
    out(next) {
      for (const [k, v] of Object.entries(next)) {
        if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(k)) throw new Error(`exa.out name "${k}" should be a plain name`);
        if (typeof v !== "number" && v !== null) throw new Error(`exa.out ${k} needs a number, got ${typeof v}`);
        if (Number.isNaN(v)) throw new Error(`exa.out ${k} is NaN`);
        outs[k] = v === Infinity || v === -Infinity ? null : v;
      }
      if (checking) return;
      if (performance.now() - sentAt > 90) { clearTimeout(later); send(); } else later ??= setTimeout(send, 90);
    },
    /** fn(dt, t) every frame, in seconds. Returns a function that stops it. */
    loop(fn) { loops.add(fn); return () => loops.delete(fn); },
    /** fn(0…1) over `seconds`, eased. Resolves at the end. */
    tween(seconds, fn, { linear = false } = {}) {
      return new Promise((done) => {
        let t = 0;
        const stop = exa.loop((dt) => {
          t = Math.min(1, t + dt / Math.max(0.001, seconds));
          fn(linear ? t : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
          if (t >= 1) { stop(); done(); }
        });
      });
    },
    /** Under the picture, or with x and y in it, beside what it acts on. */
    button(label, fn, { primary = false, x, y } = {}) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      if (primary) b.className = "primary";
      b.addEventListener("click", () => { safely(fn)(); post({ type: "record", text: `Pressed "${b.textContent}"` }); });
      if (x === undefined) row.insertBefore(b, say);
      else {
        Object.assign(b.dataset, { x: num({ x }, "x"), y: num({ y }, "y") });
        over.append(b);
        fit();
      }
      const handle = {
        label(s) { if (b.textContent !== s) { b.textContent = s; if (b.parentNode === over) fit(); } return handle; },
        enable(on = true) { b.disabled = !on; return handle; },
        show(on = true) { if (b.hidden === on) { b.hidden = !on; if (b.parentNode === over) fit(); } return handle; },
        at(x, y) { Object.assign(b.dataset, { x: num({ x }, "x"), y: num({ y }, "y") }); if (b.parentNode !== over) over.append(b); fit(); return handle; },
      };
      return handle;
    },
    /** One line of plain words beside the buttons, for what just happened. */
    status(text = "") {
      // A walkthrough has the line to itself: what the scene would say about its settings comes after.
      const words = tidy(text);
      if (walk?.on) return;
      // So have a question and the reason for its answer, until they press on.
      if (calls?.quiet) { calls.late = words; return; }
      if (say.textContent !== words) say.textContent = words;
    },
    /** fn("A") for each letter typed on the learner's keyboard, "Backspace" for that. */
    typing(fn) { if (!typists.length) post({ type: "typing" }); typists.push(fn); },
    /**
     * Held down to move or drive something, on screen or with the arrow keys or WASD.
     * x (right is 1) and y (up is 1) ease between -1 and 1, so what they drive doesn't jerk.
     */
    pad(names) {
      if (pad) throw new Error("One exa.pad per scene: keep it, and use show(false) in steps that don't need it");
      const given = Object.keys(names ?? {});
      const odd = given.find((k) => !(k in GLYPHS));
      if (odd || !given.length) throw new Error(`exa.pad takes ${Object.keys(GLYPHS).join(", ")}, each with a word for what it does${odd ? `, not "${odd}"` : ""}`);
      const groups = [["left", "right"], ["space", "down", "up"]].map((keys, i) => {
        const box = document.createElement("div");
        box.className = i ? "keys end" : "keys";
        for (const k of keys) if (names[k]) box.append(key(k, String(names[k])));
        return box;
      });
      row.prepend(groups[0]);
      row.append(groups[1]);
      pad = { x: 0, y: 0, held: new Set(), given, names, groups, on: true };
      row.classList.add("padded");
      post({ type: "keys", keys: given });
      const handle = {
        get x() { return pad.x; },
        get y() { return pad.y; },
        show(on = true) {
          if (pad.on === on) return handle;
          pad.on = on;
          groups.forEach((g) => (g.hidden = !on));
          row.classList.toggle("padded", on);
          if (!on) letGo();
          post({ type: "keys", keys: on ? given : [] });
          return handle;
        },
      };
      for (const k of Object.keys(GLYPHS)) Object.defineProperty(handle, k, { get: () => pad.held.has(k) });
      return handle;
    },
    /** For the author only: worked out when the scene is checked, never while a learner has it. */
    probe(name, fn) { probes.push([String(name), fn]); },
    random: spread,
    lerp: (a, b, t) => a + (b - a) * t,
    /**
     * The nearest of a list of numbers, holding on to the last answer until another is clearly nearer:
     * something halfway between two would otherwise flicker from one to the other.
     */
    snap(v, list, was, hold = 0.2) {
      // A whole run of values at once: a stay too short to be meant (a glide passing over a note) goes to a neighbour.
      if (Array.isArray(v)) {
        const out = [];
        for (const x of v) out.push(exa.snap(x, list, out.at(-1), hold));
        const least = Math.max(2, Math.round(was ?? v.length * 0.03));
        for (let i = 0; i < out.length;) {
          let end = i;
          while (end < out.length && out[end] === out[i]) end++;
          if (end - i < least && i > 0 && end < out.length) {
            const mid = (i + end) / 2;
            const [a, b] = [out[i - 1], out[end]];
            for (let k = i; k < end; k++) out[k] = k < mid ? a : b;
          }
          i = end;
        }
        return out;
      }
      const best = list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
      if (was === undefined || was === best || !list.includes(was)) return best;
      return Math.abs(was - v) - Math.abs(best - v) > hold * Math.abs(best - was) ? best : was;
    },
    clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    format: (n, digits = 0) => (Number.isFinite(n) ? Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("-", "−") : "—"),
  };
  // What a toolbox paints under the picture instead of drawing as parts: {colours(), setting(), kind(), box()}, so a check knows it's there.
  const layers = [];
  let walk;
  /** A run of exa.cases, for the check to answer. */
  let calls;
  /** Boxes to type in (exa.input), for the check to fill. */
  const fields = [];
  let step;
  const shots = {};
  window.__EXA_KIT__ = (install) => install(exa, { kinds: KINDS, NS, f1, num, paint, post, shots, tour: (w) => ((walk = w).step = step), tried: (c) => { calls = c; }, over, fit, fields, values, changed, walking: () => !!walk?.on, checking, safely, redraw: () => { if (Object.keys(values).length) for (const w of watchers) if (!w.tells) watch(() => safely(w.fn)(values)); }, tells: () => { if (watcher) watcher.tells = true; }, row, say, fixes, touched: () => touched, svg, layers, colour: (c) => rgbOf(paint(c)), point });
  window.exa = exa;

  // ---- checking: run it, move every slider, press every button, and look ----
  const shownIn = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.style?.display === "none" || e.style?.visibility === "hidden" || (e.style?.opacity !== "" && Number(e.style?.opacity) < 0.15)) return false;
    }
    return true;
  };
  /** Behind a panel drawn to hide an earlier scene. */
  const behind = (t) => {
    const b = t.getBoundingClientRect();
    const all = svg.getBoundingClientRect();
    const k = Math.min(all.width / W, all.height / H) || 1;
    return document.elementsFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2).some((e) => {
      if (!svg.contains(e) || e === svg || !(t.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) || e.style.fill === "none" || !shownIn(e) || Number(e.style.opacity || 1) < 0.95) return false;
      const r = e.getBoundingClientRect();
      return r.width * r.height > W * H * k * k * 0.5;
    });
  };
  // The colours on screen in any setting, in plain words, so text that names one can be checked.
  const hues = new Set();
  const named = new Map();
  let dab;
  function rgbOf(css) {
    dab ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const probe = document.createElement("i");
    probe.style.color = css;
    document.body.append(probe);
    dab.clearRect(0, 0, 1, 1);
    dab.fillStyle = getComputedStyle(probe).color;
    probe.remove();
    dab.fillRect(0, 0, 1, 1);
    return [...dab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
  }
  const brightness = (css) => { const [r, g, b] = rgbOf(css); return 0.3 * r + 0.59 * g + 0.11 * b; };
  function hueOf(css) {
    if (named.has(css)) return named.get(css);
    const [r, g, b] = rgbOf(css);
    const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
    const d = hi - lo;
    const h = !d ? 0 : 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const out = d < 0.13 ? "grey" : String(Math.round(h)) + (hi < 0.55 ? "d" : "");
    named.set(css, out);
    return out;
  }
  function colours() {
    for (const l of layers) for (const c of l.colours()) hues.add(hueOf(paint(c)));
    for (const el of svg.querySelectorAll("rect,circle,line,path,text,stop")) {
      const s = el.style;
      const css = el.tagName === "stop" ? [s.stopColor] : [s.fill, s.stroke];
      for (const c of css) if (c && c !== "none" && !c.startsWith("url") && !(el.tagName === "text" && c === s.stroke) && !hues.has(hueOf(c)) && (el.tagName === "stop" || shownIn(el))) hues.add(hueOf(c));
    }
  }
  const under = (what) => layers.map((l) => l[what]()).join("|");
  /** What the picture is made of, leaving out where things are and what their numbers read. */
  const makeup = () => [...svg.querySelectorAll("rect,circle,line,path,text"), ...row.querySelectorAll("button:not([hidden])")].filter((e) => shownIn(e) && !e.closest("defs,clipPath")).map((e) => e.tagName + (e.style.fill ?? "") + (e.style.stroke ?? "") + (e.childElementCount ? "" : e.textContent.replace(/[\d.,−-]+/g, "#"))).join("|") + under("kind");
  /** Everything the learner can see, exactly as it is: a change in a hidden part is no change. */
  const visible = () => [...svg.querySelectorAll("rect,circle,line,path,text")].filter((e) => shownIn(e) && !e.closest("defs,clipPath")).map((e) => { let at = ""; for (let g = e.parentElement; g && g !== svg; g = g.parentElement) at += (g.getAttribute("transform") ?? "") + g.style.opacity; return at + e.outerHTML; }).join("") + under("setting");
  const cut = (s) => (s.length > 40 ? s.slice(0, 39) + "…" : s);
  function look(when) {
    colours();
    const box = svg.getBoundingClientRect();
    const scale = Math.min(box.width / W, box.height / H) || 1;
    const [left, top] = [box.left + (box.width - W * scale) / 2, box.top + (box.height - H * scale) / 2];
    const texts = [...svg.querySelectorAll("text")].filter((t) => t.textContent.trim() && shownIn(t) && !behind(t)).map((t) => {
      // A tag or card is as big as its box, not its words.
      const box = t.previousElementSibling?.tagName === "rect" && t.parentNode !== svg && t.parentNode.dataset.boxed ? t.previousElementSibling : t;
      const b = box.getBoundingClientRect();
      return { text: t.textContent.trim(), x1: (b.left - left) / scale, y1: (b.top - top) / scale, x2: (b.right - left) / scale, y2: (b.bottom - top) / scale };
    });
    // (During a walkthrough they're put away.)
    for (const b of over.children) if (!b.hidden && b.offsetWidth) { const r = b.getBoundingClientRect(); texts.push({ text: b.textContent, x1: (r.left - left) / scale, y1: (r.top - top) / scale, x2: (r.right - left) / scale, y2: (r.bottom - top) / scale }); }
    for (const t of texts) {
      if (/NaN|undefined|Infinity|\[object/.test(t.text)) errors.push(`A label reads "${cut(t.text)}" ${when}`);
      if (t.x1 < -2 || t.y1 < -1 || t.x2 > W + 2 || t.y2 > H + 3) fixes.add(`"${cut(t.text)}" runs off the picture ${when} (it spans x ${Math.round(t.x1)}…${Math.round(t.x2)}, y ${Math.round(t.y1)}…${Math.round(t.y2)}; the picture is ${W}×${H})`);
    }
    // Words on a sign that's too short for them.
    const plates = [...svg.querySelectorAll("rect")].filter((e) => !e.closest("defs,clipPath,[data-boxed]") && e.style.fill !== "none" && Number(e.style.opacity || 1) > 0.6 && shownIn(e)).slice(0, 200).map((e) => { const b = e.getBoundingClientRect(); return { x1: (b.left - left) / scale, y1: (b.top - top) / scale, x2: (b.right - left) / scale, y2: (b.bottom - top) / scale }; });
    for (const t of texts) {
      const tall = t.y2 - t.y1, r = plates.findLast((r) => r.y1 <= t.y1 + 2 && r.y2 >= t.y2 - 2 && r.y2 - r.y1 < tall * 2.4 && t.x1 < r.x1 - 1 && t.x2 > r.x2 + 1 && r.x2 - r.x1 > (t.x2 - t.x1) * 0.6);
      if (r) notes.add(`"${cut(t.text)}" is wider than the box behind it ${when}: make the box ${Math.ceil(t.x2 - t.x1 + 16)} wide`);
    }
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const [a, b] = [texts[i], texts[j]];
      if (Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 3 && Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 4) fixes.add(`"${cut(a.text)}" and "${cut(b.text)}" overlap ${when}`);
    }
    for (const el of svg.querySelectorAll("*")) for (const a of el.attributes) if (a.value.includes("NaN")) { errors.push(`A <${el.tagName}> has NaN in ${a.name} ${when}`); break; }
    for (const el of targets) {
      const b = el.getBoundingClientRect();
      if (el.isConnected && b.width && Math.max(b.width, b.height) / scale < 18) notes.add("Something to click or drag is smaller than 18px: make it bigger");
    }
    return [...new Set([...texts.map((t) => t.text), say.textContent].filter((t) => /\d/.test(t)))].slice(0, 14);
  }
  /** A line's own path, worked out from its ends, through this box. */
  function runs(l, x1, x2, y1, y2) {
    const m = l.getScreenCTM();
    const [p, q] = [1, 2].map((n) => new DOMPoint(l[`x${n}`].baseVal.value, l[`y${n}`].baseVal.value).matrixTransform(m));
    let [from, to] = [0, 1];
    for (const [a, d, lo, hi] of [[p.x, q.x - p.x, x1, x2], [p.y, q.y - p.y, y1, y2]]) {
      if (Math.abs(d) < 1e-6) { if (a < lo || a > hi) return false; continue; }
      const [u, v] = [(lo - a) / d, (hi - a) / d];
      from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v));
    }
    return from < to;
  }
  /** Labels with something solid on top of them right now. */
  function covered() {
    const out = [];
    for (const t of svg.querySelectorAll("text")) {
      if (!t.textContent.trim() || !shownIn(t) || behind(t)) continue;
      const b = t.getBoundingClientRect();
      const own = t.parentNode === svg ? t : t.parentNode;
      const over = [0.15, 0.5, 0.85].filter((k) => {
        const stack = document.elementsFromPoint(b.left + b.width * k, (b.top + b.bottom) / 2);
        // Labels let the pointer through, so they aren't in the stack: what comes later in the page is on top.
        return stack.some((e) => svg.contains(e) && t.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING && e.tagName !== "text" && !e.dataset.glow && !(own.dataset.boxed && own.contains(e)) && e.getAttribute("fill") !== "transparent" && e.style.fill !== "none" && shownIn(e) && Number(e.style.opacity || 1) > 0.4);
      });
      if (over.length) out.push(cut(t.textContent.trim()));
    }
    // A thin line is easy to miss between points: worked out from its ends.
    const lines = [...svg.querySelectorAll("line")].slice(0, 160).filter((l) => shownIn(l) && Number(l.style.opacity || 1) > 0.4 && parseFloat(l.style.strokeWidth || "2") >= 1.5);
    for (const t of lines.length ? svg.querySelectorAll("text") : []) {
      const name = cut(t.textContent.trim());
      if (!name || out.includes(name) || !shownIn(t) || behind(t)) continue;
      const b = t.getBoundingClientRect(), [x1, x2, y1, y2] = [b.left + 3, b.right - 3, b.top + b.height * 0.3, b.bottom - b.height * 0.3];
      if (lines.some((l) => t.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING && runs(l, x1, x2, y1, y2))) out.push(name);
    }
    return out;
  }
  /** Words with the edge of a solid shape behind them that wasn't there as the step opened. */
  const settled = new WeakMap();
  const edged = polish(function edged(opening = false) {
    const out = [];
    const all = W * H * stageBox().k ** 2;
    const lines = [...svg.querySelectorAll("line")].slice(0, 160).filter((l) => shownIn(l) && Number(l.style.opacity || 1) > 0.5 && !l.style.strokeDasharray && parseFloat(l.style.strokeWidth || "2") >= 2);
    // A curve is thin and has no box worth the name: followed along its length.
    const curves = [...svg.querySelectorAll("path")].filter((e) => e.style.fill === "none" && e.style.stroke !== "none" && parseFloat(e.style.strokeWidth || "2") >= 1.5 && !e.style.strokeDasharray && Number(e.style.opacity || 1) > 0.5 && !e.closest("defs,clipPath,[data-boxed]") && shownIn(e)).slice(0, 40).map((e) => {
      const long = e.getTotalLength(), m = e.getScreenCTM(), n = Math.min(160, Math.ceil(long / 5));
      // A line not drawn yet has no points to ask for, and asking is an error.
      if (!long || !m) return { e, points: [] };
      return { e, points: Array.from({ length: n + 1 }, (_, i) => { const p = e.getPointAtLength((long * i) / Math.max(1, n)).matrixTransform(m); return [p.x, p.y]; }) };
    });
    for (const t of svg.querySelectorAll("text")) {
      // A card's number or a key's note goes about with its own thing, and passes over others.
      if (t.parentNode !== svg || t.textContent.trim().length < 4 || !shownIn(t) || behind(t)) continue;
      const b = t.getBoundingClientRect(), points = [0.08, 0.3, 0.5, 0.7, 0.92], under = new Map();
      for (const k of points) for (const e of document.elementsFromPoint(b.left + b.width * k, (b.top + b.bottom) / 2)) {
        if (!svg.contains(e) || e === svg || !/^(rect|circle|path)$/.test(e.tagName) || e.dataset.glow || e.closest("[data-boxed]") || e.getAttribute("fill") === "transparent" || e.style.fill === "none" || Number(e.style.opacity || 1) < 0.6 || !shownIn(e)) continue;
        under.set(e, (under.get(e) ?? 0) + 1);
      }
      for (const [e, n] of under) if (n === points.length) under.delete(e);
      else { const r = e.getBoundingClientRect(); if (r.width * r.height > all * 0.3) under.delete(e); }
      for (const c of curves) if (c.points.some(([x, y]) => x > b.left + 2 && x < b.right - 2 && y > b.top + b.height * 0.2 && y < b.bottom - b.height * 0.2)) under.set(c.e, 1);
      for (const l of lines) { const half = (parseFloat(l.style.strokeWidth || "2") / 2) * stageBox().k; if (runs(l, b.left + 2 - half, b.right - 2 + half, b.top + b.height * 0.2 - half, b.bottom - b.height * 0.2 + half)) under.set(l, 1); }
      if (opening) settled.set(t, new Set(under.keys()));
      else if ([...under.keys()].some((e) => !settled.get(t)?.has(e))) out.push(cut(t.textContent.trim()));
    }
    return out;
  }, []);
  /** A small drawing in a big panel reads as unfinished. */
  function fills() {
    const all = [...svg.querySelectorAll("rect,circle,line,path,text")].filter((e) => shownIn(e) && !e.closest("clipPath")).map((e) => e.getBoundingClientRect()).concat(layers.map((l) => l.box())).filter((b) => b.width || b.height);
    if (!all.length) return;
    const o = svg.getBoundingClientRect();
    const k = Math.min(o.width / W, o.height / H) || 1;
    const [x1, y1] = [Math.min(...all.map((b) => b.left)), Math.min(...all.map((b) => b.top))];
    const [w, h] = [(Math.max(...all.map((b) => b.right)) - x1) / k, (Math.max(...all.map((b) => b.bottom)) - y1) / k];
    if (w * h < W * H * (boot.wide ? 0.45 : 0.38)) notes.add(`The drawing covers only ${Math.round(w)}×${Math.round(h)} of the ${W}×${H} picture: make it bigger`);
  }
  /** Shapes in skin colours that look like limbs and faces, not a hand or an ear up close. */
  const skins = () => [...svg.querySelectorAll("path,line,circle,rect")].filter((e) => /hue-skin/.test(e.style.fill + e.style.stroke) && shownIn(e)).length >= 3;
  async function check(cases, plays, options, was) {
    await document.fonts?.ready;
    // Until the window has laid this frame out everything measures 0, and every look at the layout would pass.
    for (let i = 0; i < 100 && !(svg.getBoundingClientRect().height > 0); i++) await new Promise((done) => setTimeout(done, 20));
    if (!(svg.getBoundingClientRect().height > 0)) notes.add("Explore Anything couldn't measure the picture, so overlaps and words running off weren't checked");
    const seen = [];
    // The window the learner is using shares this thread: work in slices, so what they're watching never freezes.
    const slice = new MessageChannel();
    let woke = performance.now();
    let away = 0;
    const clock = () => performance.now() - away;
    const breathe = async () => {
      const at = performance.now();
      if (at - woke < 12) return;
      await new Promise((go) => { slice.port1.onmessage = go; slice.port2.postMessage(0); });
      woke = performance.now();
      // A rest between two stretches of work: neither is a loop that never ends. (The timer that would say so waits behind these messages.)
      turn = 0;
      away += woke - at;
    };
    const run = async (seconds) => {
      turn = 0;
      for (let t = 0; t < seconds && !errors.length; t += 1 / 30) {
        advance(1 / 30);
        while (layers.some((l) => l.settling?.())) await breathe();
        await breathe();
      }
    };
    /** Lets it run, counting each second which words had something over them, or its edge behind them. */
    const overWords = async (seconds, hidden, crossed) => {
      for (let i = 0; i < seconds; i++) {
        await run(1);
        for (const [found, seen] of [[covered(), hidden], [edged(), crossed]]) for (const t of new Set(found)) seen.set(t, (seen.get(t) ?? 0) + 1);
      }
    };
    /** Once for each word: where it was seen first is enough to go and move it. */
    const told = new Set();
    const through = (t, when) => { if (!told.has(t)) notes.add(`Something slides behind "${t}" ${when}, so its edge shows through the words: keep what moves clear of them`); told.add(t); };
    const buttons = () => [...document.querySelectorAll("#row button:not(.sound):not(.key):not(.step):not(.case), #over button")];
    const snap = (when) => shots.take?.(when, say.textContent, buttons().filter((b) => !b.hidden && b.parentNode === row && !row.classList.contains("walking")).map((b) => b.textContent));
    fit();
    take(cases[0].values);
    // The walkthrough first, as it plays: each beat as it ends.
    const toured = clock(), opens = !!walk?.on;
    if (walk?.on) {
      const beats = walk.beats.length;
      for (let i = 0; i < beats && !errors.length; i++) {
        const when = `beat ${i + 1} of ${beats}`;
        for (let t = 0; t < 20 && walk.t < walk.beats[walk.at].seconds && !errors.length; t += 0.2) await run(0.2);
        seen.push({ when, numbers: look(when), out: { ...outs } });
        for (const t of covered()) fixes.add(`Something is drawn over "${t}" in ${when}: move one of them`);
        snap(when);
        if (clock() - toured > 3000) break;
        if (i < beats - 1) walk.next();
      }
      turn = 0;
      walk.finish();
    }
    /** What each beat leaves on screen: to the nearest pixel, and only its words and which parts are there. */
    const replay = () => { const out = []; turn = 0; walk.start(); for (let i = 0; i < walk.beats.length; i++) { walk.over(); out.push([say.textContent + visible().replace(/\d+\.\d+/g, (n) => String(Math.round(Number(n)))), say.textContent + [...svg.querySelectorAll("rect,circle,line,path,text")].filter((e) => shownIn(e) && !e.closest("defs,clipPath")).map((e) => e.tagName + e.style.fill + e.style.stroke + (e.tagName === "text" ? e.textContent : "")).join("|")]); if (i < walk.beats.length - 1) walk.next(); } walk.finish(); return out; };
    // Played straight again it should look the same; if it does now, it should later too, once they've played with it.
    // Where something drifts by all the while (dust, a road) the pictures never match, so its words are compared.
    const first = opens && !errors.length && !layers.length && !calls?.on ? replay() : undefined;
    if (first) await run(0.7);
    const next = first && replay();
    const steady = next ? [0, 1].find((how) => next.every((b, i) => b[how] === first[i][how])) : undefined;
    if (opens && !errors.length && !calls?.on) {
      // The settings are what they are when it hands over: the picture should be of them.
      const left = visible(), said = say.textContent;
      const names = Object.keys(cases[0].values).filter((n) => cases.some((c) => c.values[n] !== cases[0].values[n]));
      for (const w of watchers) if (w.names.some((n) => names.includes(n))) { turn = 0; safely(w.fn)(values); }
      if (steady === 0 && names.length && loops.size <= 1 && visible() !== left) notes.add(`When the walkthrough ends the picture isn't what its sliders say (${names.map((n) => `${n} = ${f1(values[n])}`).join(", ")}): in done, draw it for the settings as they stand`);
      say.textContent = said;
      // Back to how it hands over.
      turn = 0;
      walk.start();
      turn = 0;
      walk.finish();
    }
    // Then each case they're asked to call: what it says and shows once they have.
    for (let i = 0; calls?.on && i < calls.size && !errors.length && i < 6; i++) {
      turn = 0;
      await run(0.5);
      const asked = say.textContent;
      const before = svg.innerHTML + under("setting");
      if (!i) snap(`case 1: "${asked}"`);
      const answering = i % 2 ? calls.answer(i) : calls.wrong(i);
      const when = `case ${i + 1}, "${asked}", answered "${answering}"`;
      let over = false;
      void Promise.resolve(calls.call(answering)).then(() => { over = true; });
      for (let t = 0; t < 14 && !over && !errors.length; t++) { await run(1); await null; }
      if (!over) fixes.add(`Case ${i + 1} is still going after 14 s: show the result sooner, or have show return without waiting for something that runs on`);
      if (svg.innerHTML + under("setting") === before) fixes.add(`Nothing in the picture changes when case ${i + 1} ("${cut(asked)}") is answered: show it happening, not only the words`);
      seen.push({ when, numbers: look(when), out: { ...outs } });
      for (const t of covered()) fixes.add(`Something is drawn over "${t}" in ${when}: move one of them`);
      snap(when);
      if (i < calls.size - 1) calls.next();
    }
    // Over: the picture goes back to what the sliders say.
    if (calls?.on) calls.next();
    const started = clock();
    // A fluid works itself out in here too: it gets the time for that, and the author isn't told their code is slow.
    const room = layers.length ? 1.4 : 1;
    let frames = 0;
    const controls = () => (pad?.on ? pad.given.map((k) => pad.names[k]) : []);
    let shown = [];
    const drawn = [];
    for (const { when, values: at } of cases) {
      turn = 0;
      take(at);
      await run(1);
      frames += 30;
      if (at === cases[0].values) {
        shown = [...buttons().filter((b) => !b.hidden).map((b) => b.textContent), ...controls()];
        const many = buttons().filter((b) => !b.hidden && b.parentNode === row).length;
        if (many > 3) fixes.add(`${many} buttons in a row is a control panel, not a picture. Let the learner tap or drag the thing itself (part.click, part.drag), and keep at most two buttons`);
        fills();
        edged(true);
        for (const t of covered()) fixes.add(`Something is drawn over "${t}" as the step opens: move one of them`);
      }
      else for (const t of covered()) notes.add(`Something is drawn over "${t}" ${when}: give the label room for that`);
      seen.push({ when, numbers: look(when), out: { ...outs } });
      if (at !== cases[0].values) for (const t of edged()) through(t, when);
      if (at === cases[0].values || cases.length < 4) snap(walk && at === cases[0].values ? "then it's the learner's" : when);
      drawn.push(visible() + row.textContent + JSON.stringify(outs));
      if (clock() - started > 1800 * room) break;
    }
    take(cases[0].values);
    used.clear();
    for (const b of buttons()) {
      if (b.hidden || b.disabled || clock() - started > 2600 * room) continue;
      turn = 0;
      const when = `after "${b.textContent}"`;
      b.click();
      // Passing over a label is fine; stopping on it, or coming back to it, isn't.
      const hidden = new Map(), crossed = new Map();
      await overWords(6, hidden, crossed);
      for (const [t, times] of hidden) if (times > 1) notes.add(`Something keeps covering "${t}" ${when}: give what moves its own track, clear of the words`);
      frames += 180;
      await null;
      seen.push({ when, numbers: look(when), out: { ...outs } });
      if (b === buttons()[0] || b.classList.contains("primary")) snap(`6 s ${when}`);
      // And pressed again, as people do: what a second press adds has to have room too.
      if (b.isConnected && !b.hidden && !b.disabled && !errors.length && clock() - started < 2300 * room) {
        const before = new Set(hidden.keys());
        turn = 0;
        b.click();
        await overWords(3, hidden, crossed);
        frames += 90;
        look(`after "${b.textContent}" twice`);
        for (const [t, times] of hidden) if (times > 1 && !before.has(t)) notes.add(`Something keeps covering "${t}" after "${b.textContent}" is pressed twice: give what moves its own track, clear of the words`);
      }
      for (const [t, times] of crossed) if (times > 1) through(t, when);
    }
    // What they might type: nothing, a little, and as much as fits.
    for (const f of fields) {
      const first = f.field.value;
      for (const v of f.tries) {
        if (errors.length) break;
        f.set(v);
        turn = 0;
        await run(0.5);
        const when = `with "${cut(String(v))}" typed into "${f.label}"`;
        seen.push({ when, numbers: look(when), out: { ...outs } });
      }
      f.set(first);
    }
    // Each thing they can tap, once, the way they'd come to it: straight after the walkthrough, or as it opens.
    const tapped = [];
    const silent = [];
    for (const el of taps.filter((e) => e.isConnected && shownIn(e)).slice(0, 8)) {
      if (errors.length || clock() - started > 2750 * room) break;
      take(cases[0].values);
      if (walk && !calls?.on) { turn = 0; walk.start(); turn = 0; walk.finish(); }
      turn = 0;
      await run(0.4);
      if (!el.isConnected || !shownIn(el)) continue;
      const was = [say.textContent, JSON.stringify(outs), loops.size ? "" : svg.innerHTML].join("|");
      const words = say.textContent;
      const b = el.getBoundingClientRect();
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 }));
      await run(2.5);
      frames += 90;
      await null;
      const name = cut((el.textContent || el.parentNode?.textContent || el.tagName).trim()) || el.tagName;
      look(`after tapping "${name}"`);
      for (const t of covered()) fixes.add(`Something is drawn over "${t}" after tapping "${name}": give it a place of its own`);
      if ([say.textContent, JSON.stringify(outs), loops.size ? "" : svg.innerHTML].join("|") === was) silent.push(name);
      tapped.push(`tapping "${name}" at ${Math.round((b.x - svg.getBoundingClientRect().x) * W / svg.getBoundingClientRect().width)},${Math.round((b.y - svg.getBoundingClientRect().y) * H / svg.getBoundingClientRect().height)}: ${say.textContent !== words ? say.textContent || "clears the words" : "no words about it"}`);
    }
    if (silent.length) notes.add(`The first tap on ${silent.map((n) => `"${n}"`).slice(0, 3).join(", ")} seems to do nothing: no words, no number, and no change if the picture is still. It has to work the first time, straight after the walkthrough too`);
    take(cases[0].values);
    // Each button again with the sliders at their ends: words written for the start often aren't true there.
    const elsewhere = [...tapped];
    for (const { when, values: at } of cases.slice(1).filter((c) => !c.all)) for (const name of buttons().filter((b) => !b.hidden && !b.disabled).map((b) => b.textContent)) {
      if (errors.length || clock() - started > 2900 * room) break;
      turn = 0;
      take(at);
      await run(0.3);
      const b = buttons().find((x) => x.textContent === name && !x.hidden && !x.disabled);
      if (!b) continue;
      b.click();
      const hidden = new Map(), crossed = new Map();
      await overWords(4, hidden, crossed);
      for (const [t, times] of hidden) if (times > 1) notes.add(`Something keeps covering "${t}" after "${name}" ${when}: give what moves its own track, clear of the words`);
      for (const [t, times] of crossed) if (times > 1) through(t, `after "${name}" ${when}`);
      frames += 130;
      await null;
      take(cases[0].values);
    }
    /** Things drawn as groups (a person, a car, a machine) that are in the picture. */
    const things = () => { const r = svg.getBoundingClientRect(); return [...svg.children].filter((e) => { if (e.tagName !== "g" || !shownIn(e)) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.right > r.left + 4 && b.left < r.right - 4 && b.bottom > r.top + 4 && b.top < r.bottom - 4; }).length; };
    const present = things();
    // Long after: does what's left on screen still mean something?
    if (!errors.length && loops.size && clock() - started < 2600 * room) {
      const until = clock() + 500;
      let t = 0;
      for (; t < 24 && clock() < until && !errors.length; t += 0.5) await run(0.5);
      if (t >= 10) snap(`${Math.round(t)} s later, nothing pressed`);
      if (present && !things()) fixes.add(`After ${Math.round(t)} s everything has moved out of the picture and it's empty: bring it back round, or stop and start again`);
    }
    // Each held control, alone and then while driving on.
    if (pad?.on && !errors.length) {
      const idle = [];
      for (const k of pad.given) {
        let does = false;
        for (const keys of [[k], ["up", k], ["down", k]]) {
          if (errors.length || clock() - started > 3200 * room) { does = true; break; }
          take(cases[0].values);
          const was = visible() + row.textContent + JSON.stringify(outs);
          turn = 0;
          for (const n of keys) press(n, true);
          await run(1);
          frames += 30;
          letGo();
          if (visible() + row.textContent + JSON.stringify(outs) !== was) { does = true; break; }
        }
        if (!does) idle.push(pad.names[k]);
        look(`holding "${pad.names[k]}"`);
      }
      if (idle.length) fixes.add(`Holding ${idle.map((n) => `"${n}"`).join(" or ")} changes nothing: read pad.x, pad.y or pad.space inside exa.loop`);
    }
    // Each answer as it's tapped.
    for (let n = 1; guessers.length && n <= options && !errors.length; n++) {
      take(cases[0].values);
      turn = 0;
      guess(n);
      await run(0.5);
      look(`with answer ${n} tapped`);
    }
    guess(0);
    // What answering the step's question does, each from the step as written.
    for (const { when, values: at } of plays) {
      if (errors.length || clock() - started > 3400 * room) break;
      take(cases[0].values);
      await run(0.5);
      const before = svg.innerHTML + under("setting");
      turn = 0;
      take({ ...cases[0].values, ...at });
      await run(4);
      frames += 135;
      await null;
      if (svg.innerHTML + under("setting") === before) fixes.add(`Nothing in the picture changes ${when}: have the code watch ${Object.keys(at).join(", ")} with exa.on and act on it`);
      seen.push({ when, numbers: look(when), out: { ...outs } });
    }
    // What they can take hold of: it stays under the finger, and nothing breaks at the far corners.
    for (const g of grabs.filter((g) => g.el.isConnected && shownIn(g.el)).slice(0, 4)) {
      if (errors.length || clock() - started > 3500 * room) break;
      take(cases[0].values);
      turn = 0;
      await run(0.3);
      if (!g.el.isConnected || !shownIn(g.el)) continue;
      const middle = () => { const b = g.part.el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, big: Math.max(b.width, b.height) }; };
      const [from, k] = [middle(), stageBox().k];
      const at = new DOMPoint(from.x, from.y).matrixTransform(svg.getScreenCTM().inverse());
      if (!(k > 0) || at.x < 0 || at.x > W || at.y < 0 || at.y > H) continue;
      g.move(at.x, at.y);
      await run(0.1);
      const to = middle(), far = Math.hypot(to.x - from.x, to.y - from.y) / k;
      if (far > Math.max(30, from.big / k / 2)) fixes.add(`Something they drag jumps ${Math.round(far)} px the moment it's picked up, at ${Math.round(at.x)},${Math.round(at.y)}: work the setting out from where it's drawn now, so it stays under the finger`);
      for (const [x, y] of [[8, 8], [W - 8, H - 8], [at.x, at.y]]) { g.move(x, y); await run(0.1); look(`dragged to ${Math.round(x)},${Math.round(y)}`); }
      g.end(at.x, at.y);
      await run(0.3);
    }
    // Every sentence it can say, and the two settings furthest apart where it says it: one written for the start is
    // often false somewhere in between, where nobody looked.
    const lines = new Map();
    /** Every sum on screen on the way, with where: rounded piece by piece, it's out by one at some settings only. */
    const sums = new Map();
    const ones = new Map();
    const add = (setting) => { for (const t of [say, ...svg.querySelectorAll("text")]) { const s = t.textContent; if (s.includes("=") && s.length < 200 && sums.size < 150 && !sums.has(s) && (t === say || shownIn(t))) sums.set(s, setting); else if (ones.size < 20 && /(^|[^\d.,:/×$£€+−-])1 [a-z]{3,}s\b/.test(s)) ones.set(s, setting); } };
    const hear = (setting, of = "", v = 0) => {
      add(setting);
      const text = say.textContent.trim();
      if (!text) return;
      const key = text.replace(/[\d.,−-]+/g, "#"), was = lines.get(key), now = { text, setting, v };
      if (!was) lines.set(key, { of, first: now, last: now });
      else if (was.of === of && v < was.first.v) was.first = now;
      else if (was.of === of && v > was.last.v) was.last = now;
    };
    const began = clock(), spare = () => clock() - began < (layers.length ? 1200 : 3000) && !errors.length;
    const listen = async (seconds, setting, of, v) => { turn = 0; for (let i = 0; i < seconds && spare(); i++) { await run(1); await null; hear(setting, of, v); } };
    const from = cases[0].values;
    const swept = Object.keys(from).filter((n) => cases.some((c) => !c.all && c.values[n] !== from[n]));
    for (const n of swept) {
      const ends = cases.filter((c) => !c.all && c.values[n] !== from[n]).map((c) => c.values[n]).concat(from[n]);
      const [lo, hi] = [Math.min(...ends), Math.max(...ends)], whole = ends.every(Number.isInteger) && hi - lo < 40;
      for (const k of [0, 0.5, 0.25, 0.75, 0.12, 0.88, 1]) {
        if (!spare()) break;
        const v = whole ? Math.round(lo + (hi - lo) * k) : lo + (hi - lo) * k, at = `${n} = ${f1(v)}`;
        take({ ...from, [n]: v });
        await listen(loops.size ? 14 : 1, at, n, v);
        for (const i of buttons().map((_, i) => i).slice(0, 3)) for (let press = 0; press < 2; press++) {
          const b = buttons()[i];
          if (!b || b.hidden || b.disabled || !spare()) break;
          const name = b.textContent;
          b.click();
          await listen(5, `${at} after "${name}"`, n, v);
          // A switch: pressed again, it goes back.
          if (b.textContent === name) break;
        }
      }
      // A sum is off at one setting in five or so: more of them, quickly.
      if (sums.size) for (let i = 0; i <= 40 && spare(); i++) {
        const v = whole ? Math.round(lo + ((hi - lo) * i) / 40) : lo + ((hi - lo) * i) / 40;
        take({ ...from, [n]: v });
        await run(0.05);
        add(`${n} = ${f1(v)}`);
      }
      take(from);
    }
    for (const g of grabs.filter((g) => g.el.isConnected && shownIn(g.el)).slice(0, 3)) for (const [x, y] of [[0.2, 0.3], [0.5, 0.5], [0.8, 0.3], [0.35, 0.7], [0.65, 0.7], [0.5, 0.15], [0.5, 0.85]]) {
      if (!spare()) break;
      g.move(W * x, H * y);
      g.end(W * x, H * y);
      await listen(1, `with something dragged to ${Math.round(W * x)},${Math.round(H * y)}`, "drag", W * x + H * y);
    }
    take(from);
    for (const { first, last } of [...lines.values()].slice(0, 12)) elsewhere.push(first.setting === last.setting ? `${JSON.stringify(first.text)} at ${first.setting}` : `${JSON.stringify(first.text)} at ${first.setting}, and still ${first.text === last.text ? "" : `${JSON.stringify(last.text)} `}at ${last.setting}`);
    // On its own time: what comes after has as long as it had.
    away += clock() - began;
    take(cases[0].values);
    if (steady !== undefined && !errors.length && !calls?.on) {
      const odd = replay().findIndex((b, i) => b[steady] !== first[i][steady]);
      if (odd >= 0) fixes.add(`"Watch again" isn't the same once they've played with it: beat ${odd + 1} ("${cut(walk.beats[odd].say)}") is told over a different picture. reset has to put back everything the code keeps (positions, flags, runs still going), not only what it draws`);
    }
    // The size it often has: a smaller window, or a picture with sliders and a caption under it.
    if (!errors.length) {
      document.body.style.width = boot.wide ? "456px" : "344px";
      fit();
      look("in a small window");
      document.body.style.width = "";
      fit();
    }
    // A slider that changes nothing, now or on the next press, is left over from another step.
    const alone = cases.filter((c) => !c.all).length;
    const moved = Object.keys(cases[0].values).filter((n) => cases.some((c) => c.values[n] !== cases[0].values[n]));
    for (const n of moved) if ((!used.has(n) || !shown.length) && drawn.length >= alone && cases.every((c, i) => c.all || c.values[n] === cases[0].values[n] || drawn[i] === drawn[0])) fixes.add(`Moving "${n}" changes nothing in this step: leave it out with controls (controls:[] for no sliders), or make it matter`);
    // The step before left the scene at other settings, or the same ones: this step should show something it didn't.
    let same = false;
    if (was && !errors.length) {
      const seenAt = async (at) => { take(at); await run(0.8); return makeup(); };
      const [then, here] = [await seenAt({ ...cases[0].values, ...was }), await seenAt(cases[0].values)];
      same = then === here;
    }
    const each = (clock() - started - layers.reduce((sum, l) => sum + l.spent(), 0)) / Math.max(1, frames);
    if (each > 9) notes.add(`Each frame takes about ${Math.round(each)} ms to work out: draw fewer parts or reuse them with set`);
    if (!svg.children.length && !layers.length) errors.push("Nothing was drawn");
    const proved = [];
    for (const [name, fn] of probes.slice(0, 10)) {
      turn = 0;
      try {
        const found = await fn();
        // A probe that answers true or false is a sentence put to the test.
        if (found === false) fixes.add(`Not so in your own scene: "${name}". Change the words to what it does, or the scene if that's what's wrong`);
        else if (found === true) proved.push(name);
        else seen.unshift({ when: `probe ${name}`, numbers: [JSON.stringify(found) ?? "nothing"], out: {} });
      } catch (e) { fail(e); }
    }
    if (skins()) fixes.add("Someone is drawn by hand from shapes in skin colours. People are exa.figure({x, y, size, hands, feet}) in every lesson: say where the hands and feet go and it does the rest");
    const picture = errors.length ? undefined : await Promise.race([shots.sheet?.(), new Promise((r) => setTimeout(r, 2500))]).catch(() => undefined);
    post({ type: "report", picture, opens, idle: !buttons().length && !fields.length && !calls?.on && !pad && !typists.length && !svg.querySelector(".hot"), told: walk ? walk.beats.map((b) => b.say) : [], proved, elsewhere, sums: [...sums], ones: [...ones], errors: [...new Set(errors)], fix: [...fixes], warnings: [...notes], seen, hues: [...hues], same, buttons: { shown, hidden: buttons().map((b) => b.textContent).filter((t) => !shown.includes(t)) } });
  }

  /**
   * The same few things done to the scene at these settings, and what each left on screen. Run once as written and
   * once with a slider moved: if nothing at all differs, the slider does nothing here, however much else is moving.
   */
  async function trial(start, values, plays, reads) {
    await document.fonts?.ready;
    const seen = [];
    const run = async (seconds) => { turn = 0; for (let t = 0; t < seconds && !errors.length; t += 1 / 30) advance(1 / 30); seen.push(visible() + row.textContent + reads.map((n) => outs[n])); await new Promise((r) => setTimeout(r)); };
    take(start);
    walk?.finish();
    await run(0.4);
    // As the learner would: a loop that plays the slider lets go of it.
    mine(values);
    take({ ...start, ...values });
    await run(1);
    for (const b of [...document.querySelectorAll("#row button:not(.sound):not(.key):not(.step), #over button")].slice(0, 6)) if (b.isConnected && !b.hidden && !b.disabled) { b.click(); await run(2.5); }
    for (const el of taps.slice(0, 5)) if (el.isConnected && shownIn(el)) { const b = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 })); await run(1.5); }
    for (const g of grabs.slice(0, 4)) if (g.el.isConnected && shownIn(g.el)) for (const [x, y] of [[W * 0.3, H * 0.4], [W * 0.7, H * 0.6]]) { g.move(x, y); g.end(x, y); await run(0.8); }
    for (const k of pad?.on ? pad.given : []) { press(k, true); await run(0.8); letGo(); }
    for (const p of plays) { take({ ...start, ...values, ...p.values }); await run(3); }
    post({ type: "tried", seen: seen.map((s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h; }) });
  }

  let filming = false;
  for (const kind of ["pointermove", "pointerdown", "pointerup"]) addEventListener(kind, (e) => filming && post({ type: "pointer", x: e.clientX, y: e.clientY, down: e.buttons > 0 }), true);
  addEventListener("message", (e) => {
    if (e.source !== parent || !e.data) return;
    if (e.data.type === "values") {
      if (e.data.learner) { touched = true; mine(e.data.values); walk?.finish(); }
      // Going on while a walkthrough still plays: it ends there, rather than talk over the next step.
      // What was said about the last step isn't about this one either.
      if (e.data.step !== step) {
        if (step === undefined) { if (walk) walk.step = e.data.step; }
        else { walk?.leave(); calls?.stop(); say.textContent = ""; relax(); }
        step = e.data.step;
      }
      take(e.data.values);
      if (walk?.step === step) walk?.back();
      // A new step starts its readouts empty: say again what the scene measures.
      if (sentAt >= 0) { clearTimeout(later); send(); }
    }
    if (e.data.type === "filming") filming = !!e.data.on;
    if (e.data.type === "hold") hold(!!e.data.on);
    if (e.data.type === "key") press(e.data.key, !!e.data.on);
    if (e.data.type === "typed") typed(e.data.key);
    if (e.data.type === "wait") {
      guess(e.data.guess ?? 0);
      // Answered while the walkthrough still had the picture: it hands over first, or what happens next would be lost on it.
      if (row.classList.contains("wait") && !e.data.buttons) walk?.finish();
      row.classList.toggle("wait", !!e.data.buttons);
      svg.classList.toggle("wait", !!e.data.parts);
      for (const b of row.querySelectorAll("button:not(.step), .skip")) b.inert = !!e.data.buttons;
      for (const b of over.children) b.inert = !!e.data.buttons;
    }
    if (e.data.type === "theme") { document.documentElement.style.cssText = e.data.css; pale.clear(); for (const t of svg.querySelectorAll("text[data-halo]")) if (t.dataset.halo !== "off") halo(t, t.dataset.halo); papery.clear(); for (const w of words) if (w.el.isConnected) seat(w); else words.delete(w); for (const t of svg.querySelectorAll("text[data-pill]")) t.style.fill = onPill(t.dataset.pill); }
    if (e.data.type === "trial") void trial(e.data.start, e.data.values, e.data.plays ?? [], e.data.reads ?? []);
    if (e.data.type === "check") void check(e.data.cases, e.data.plays ?? [], e.data.options ?? 0, e.data.was);
  });
  window.__EXA_READY__ = () => post({ type: "ready" });
})();
