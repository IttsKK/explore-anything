// exa.fluid: air, water, smoke, heat and ink that really flow (flow.js), painted under the picture on a canvas.
// What's in the way is an ordinary part: the shape that's drawn is the shape that blocks.
__EXA_KIT__((exa, { checking, safely, svg, layers, colour, point }) => {
  const Flow = window.__EXA_FLOW__;
  const { clamp } = exa;
  /** Lift, drag and pressure are said against air at this speed, so ordinary numbers come out. */
  const UNIT = 0.5 * 100 * 100;
  const SHAPES = {
    wing: (w, { thick = 0.13, bend = 0.03 }) => {
      const [up, low] = [[], []];
      for (let i = 0; i <= 36; i++) {
        const x = (1 - Math.cos((Math.PI * i) / 36)) / 2;
        const t = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
        const c = x < 0.4 ? (bend / 0.16) * (0.8 * x - x * x) : (bend / 0.36) * (0.2 + 0.8 * x - x * x);
        up.push([(x - 0.35) * w, -(c + t) * w]);
        low.push([(x - 0.35) * w, -(c - t) * w]);
      }
      return { points: [...up, ...low.reverse().slice(1, -1)] };
    },
    drop: (w, { h = w * 0.36 }) => ({ smooth: true, points: Array.from({ length: 28 }, (_, i) => { const a = (2 * Math.PI * i) / 28; return [(-w / 2) * Math.cos(a), (h / 1.54) * Math.sin(a) * (1 + Math.cos(a)) * 0.75 + 0.12 * h * Math.sin(a)]; }) }),
    plate: (w, { h = 8 }) => ({ points: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] }),
    box: (w, { h = w }) => ({ points: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] }),
  };
  const FIELDS = {
    speed: { stops: ["blue", "teal", "yellow", "orange"], ends: ["slow", "fast"] },
    pressure: { stops: ["blue", "surface", "red"], ends: ["low pressure", "high"] },
    heat: { stops: ["cold", "surface", "hot"], ends: ["cold", "hot"] },
  };
  const SHOWS = ["lines", "dots", "none"];

  /** The drawn outline as points: whatever its curves, what blocks the fluid is what the learner sees. */
  function outline(part, n = 90) {
    const el = part.el;
    const long = el.getTotalLength();
    return Array.from({ length: n }, (_, i) => { const p = el.getPointAtLength((long * i) / n); return [p.x, p.y]; });
  }
  function reach(pts, x, y) {
    let best = 1e9;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j];
      const ex = pts[i][0] - ax;
      const ey = pts[i][1] - ay;
      const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
      best = Math.min(best, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2);
      if (ay > y !== pts[i][1] > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  }

  exa.fluid = (opts = {}) => {
    const { x: X = 0, y: Y = 0, w = exa.W - X, h = exa.H - Y, show = "lines", tone = "cool", lines = 0, dots = 0, stir = false, key = true } = opts;
    for (const [k, v] of Object.entries({ x: X, y: Y, w, h })) if (!Number.isFinite(v)) throw new Error(`exa.fluid ${k} should be a finite number`);
    if (w < 60 || h < 40) throw new Error("exa.fluid needs at least 60×40 of the picture");
    if (layers.length > 1) throw new Error("At most two fluids in a scene: they are heavy. Put several bodies in one instead");
    if (!SHOWS.includes(show)) throw new Error(`exa.fluid show: ${SHOWS.join(", ")}`);
    const windOf = (v) => { const [a, b = 0] = [v ?? 0].flat(); if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("wind is px a second: 160, or [across, down]"); return [clamp(a, -600, 600), clamp(b, -600, 600)]; };
    let wind = windOf(opts.wind);
    // Wind blows through from side to side. The sides it runs along are walls, as in a wind tunnel or a pipe.
    const along = Math.abs(wind[0]) >= Math.abs(wind[1]);
    const open = { left: false, right: false, top: false, bottom: false, ...(opts.open ? Object.fromEntries([opts.open].flat().map((s) => [s, true])) : opts.wind !== undefined ? (along ? { left: true, right: true } : { top: true, bottom: true }) : {}) };
    const make = (cell) => new Flow({ w, h, cell, open, wind });
    // Cells small enough to look smooth, and no more of them than a laptop can move 60 times a second.
    let cell = clamp(Math.sqrt((w * h) / 12800), 3, 6);
    let flow = make(cell);
    let started = false;
    let shown = show;
    let on = true;
    let field;
    let fieldParts = [];
    const bodies = [];
    const sources = [];
    const dyes = new Map();
    const seeds = [];

    // ---- bodies ----
    let moved = true;
    function solidOf(b) {
      const { x, y, rotate, spin } = b.at;
      const a = (rotate * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [ox, oy] = [x - X, y - Y];
      const grip = b.grip ?? (spin ? 1 : 0.05);
      const speed = (px, py) => [b.vel[0] - (b.vel[2] + spin * 2 * Math.PI) * (py - oy), b.vel[1] + (b.vel[2] + spin * 2 * Math.PI) * (px - ox)];
      if (b.r) return { box: [ox - b.r, oy - b.r, ox + b.r, oy + b.r], far: (px, py) => Math.hypot(px - ox, py - oy) - b.r, at: speed, grip };
      const pts = b.outline.map(([px, py]) => [ox + px * c - py * s, oy + px * s + py * c]);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], far: (px, py) => reach(pts, px, py), at: speed, grip };
    }
    function reshape(dt) {
      let still = true;
      for (const b of bodies) {
        const { x, y, rotate } = b.at;
        const was = b.was ?? [x, y, rotate];
        // How fast it is being moved, eased: a drag arrives in jerks.
        const next = b.on && dt ? [x - was[0], y - was[1], ((rotate - was[2]) * Math.PI) / 180].map((d, i) => clamp(d / dt, i > 1 ? -12 : -900, i > 1 ? 12 : 900)) : [0, 0, 0];
        b.vel = b.vel.map((v, i) => { const e = v + (next[i] - v) * 0.4; return Math.abs(e) < (i > 1 ? 0.01 : 1) ? 0 : e; });
        b.was = [x, y, rotate];
        if (b.vel.some(Boolean)) still = false;
      }
      if (!moved && still) return;
      moved = !still;
      const live = bodies.filter((b) => b.on);
      const solids = live.map(solidOf);
      live.forEach((b, i) => (b.solid = solids[i]));
      flow.shape(solids);
    }
    const NEAR = ["x", "y", "rotate", "spin"];
    function body(props = {}) {
      const { shape, w: bw = 120, r, x = X + w / 2, y = Y + h / 2, rotate = 0, spin = 0, points, d, smooth, grip, thick, bend, h: bh, in: into, ...look } = props;
      if (shape && !SHAPES[shape] && shape !== "ball") throw new Error(`f.body shape: ball, ${Object.keys(SHAPES).join(", ")}, or give points around 0,0`);
      if (!shape && !points && !d && !r) throw new Error("f.body needs a shape, r, points or d");
      const group = exa.group({ x, y, rotate, in: into });
      const style = { fill: "grey", solid: look.fill !== "none", ...look };
      const round = r || shape === "ball";
      const size = round ? r ?? bw / 2 : 0;
      const art = round ? exa.circle({ in: group, x: 0, y: 0, r: size, ...style }) : exa.path({ in: group, closed: true, smooth, ...(d ? { d } : { points }), ...(shape ? SHAPES[shape](bw, { thick, bend, ...(bh ? { h: bh } : {}) }) : {}), ...style });
      const b = { at: { x, y, rotate, spin }, r: size, grip, on: true, vel: [0, 0, 0], turned: 0, push: [0, 0], span: 0 };
      if (!round) b.outline = outline(art);
      bodies.push(b);
      moved = true;
      const handle = {
        /** The group it's drawn in: details drawn in it move with it. */
        group, art,
        get x() { return b.at.x; }, get y() { return b.at.y; }, get rotate() { return b.at.rotate; }, get spin() { return b.at.spin; },
        /** The fluid's push on it: lift is up, drag along the wind, across to the right. */
        get force() { return { lift: -b.push[1], drag: along ? b.push[0] * (wind[0] < 0 ? -1 : 1) : b.push[1] * (wind[1] < 0 ? -1 : 1), across: b.push[0] }; },
        set(next) {
          const { points: p, d: dd, r: rr, ...rest } = next;
          for (const k of NEAR) if (rest[k] !== undefined) { if (!Number.isFinite(rest[k])) throw new Error(`${k} should be a finite number`); if (b.at[k] !== rest[k]) { b.at[k] = rest[k]; moved = true; } }
          group.set({ x: b.at.x, y: b.at.y, rotate: b.at.rotate + b.turned });
          const paint = Object.fromEntries(Object.entries(rest).filter(([k]) => !NEAR.includes(k)));
          if (p || dd || rr) { if (rr) b.r = rr; art.set(rr ? { r: rr } : dd ? { d: dd } : { points: p }); if (!rr) b.outline = outline(art); moved = true; }
          if (Object.keys(paint).length) art.set(paint);
          return handle;
        },
        show(yes = true) { b.on = yes; group.show(yes); moved = true; return handle; },
        click(fn) { art.click(fn); return handle; },
        drag(move, end) { art.drag(move, end); return handle; },
      };
      b.handle = handle;
      return handle;
    }

    // ---- what feeds it: jets, burners, coolers, ink ----
    function source(props) {
      const s = { x: X + w / 2, y: Y + h - 20, r: 12, on: true, ...props };
      const check = () => {
        if (s.push) s.push = windOf(s.push);
        if (s.heat) { if (!flow.heat) flow.warm(); }
        if (s.tone && !dyes.has(String(s.tone))) { if (dyes.size > 2) throw new Error("At most three ink colours in a fluid"); dyes.set(String(s.tone), { tone: s.tone, a: null }); }
      };
      check();
      sources.push(s);
      const handle = { set(next) { Object.assign(s, next); check(); return handle; }, show(yes = true) { s.on = yes; return handle; } };
      return handle;
    }
    /** Every point of a grid inside a source, with how much it counts there: soft at the rim. */
    function within(s, cx, cy, nx, ny, ox, oy, fn) {
      const [rx, ry] = s.w ? [s.w / 2, (s.h ?? 12) / 2] : [s.r, s.r];
      const [x0, y0] = [s.x - X, s.y - Y];
      for (let j = Math.max(0, Math.floor((y0 - ry) / cy) - 1); j <= Math.min(ny - 1, Math.ceil((y0 + ry) / cy) + 1); j++) for (let i = Math.max(0, Math.floor((x0 - rx) / cx) - 1); i <= Math.min(nx - 1, Math.ceil((x0 + rx) / cx) + 1); i++) {
        const [px, py] = [Math.abs((i + ox) * cx - x0) / rx, Math.abs((j + oy) * cy - y0) / ry];
        const off = s.w ? Math.max(px, py) : Math.hypot(px, py);
        const k = clamp((1.15 - off) / 0.3, 0, 1);
        if (k > 0) fn(i, j, k);
      }
    }
    let hand;
    function feed(dt) {
      const { cx, cy, nx, ny, sx, u, v } = flow;
      for (const s of hand?.push ? [...sources, hand] : sources) {
        if (!s.on) continue;
        if (s.push) {
          const [a, b] = s.push;
          const quick = 1 - Math.exp(-dt * 20);
          within(s, cx, cy, nx + 1, ny, 0, 0.5, (i, j, k) => { u[j * sx + i] += (a - u[j * sx + i]) * k * quick; });
          within(s, cx, cy, nx, ny + 1, 0.5, 0, (i, j, k) => { v[j * sx + i] += (b - v[j * sx + i]) * k * quick; });
        }
        if (s.heat) within(s, cx, cy, nx, ny, 0.5, 0.5, (i, j, k) => { flow.heat[j * sx + i] += (s.heat - flow.heat[j * sx + i]) * k * Math.min(1, dt * 8); });
      }
      if (flow.heat && cooling) { const keep = Math.exp(-dt * cooling); for (let k = 0; k < flow.heat.length; k++) flow.heat[k] *= keep; }
    }
    const cooling = opts.cooling ?? 0.12;
    const fading = opts.fading ?? (open.left || open.right || open.top || open.bottom ? 0 : 0.05);

    // ---- ink and smoke: a finer grid that only rides along ----
    const ink = { nx: 0, ny: 0 };
    function dye(dt) {
      if (!dyes.size) return;
      if (!ink.nx) { const c = clamp(cell * (0.5 + 0.1 * dyes.size), 2.4, 6); ink.nx = Math.round(w / c); ink.ny = Math.round(h / c); ink.x = new Float32Array(ink.nx * ink.ny); ink.y = new Float32Array(ink.nx * ink.ny); }
      const { nx, ny } = ink;
      const [cx, cy] = [w / nx, h / ny];
      for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
        const [px, py] = [(i + 0.5) * cx, (j + 0.5) * cy];
        const [mx, my] = [px - 0.5 * dt * flow.uAt(px, py), py - 0.5 * dt * flow.vAt(px, py)];
        ink.x[k] = clamp((px - dt * flow.uAt(mx, my)) / cx - 0.5, 0, nx - 1.001);
        ink.y[k] = clamp((py - dt * flow.vAt(mx, my)) / cy - 0.5, 0, ny - 1.001);
      }
      const keep = Math.exp(-dt * fading);
      for (const [name, one] of dyes) {
        const a = (one.a ??= new Float32Array(nx * ny));
        const b = (one.b ??= new Float32Array(nx * ny));
        for (let k = 0; k < a.length; k++) {
          const i = ink.x[k] | 0;
          const j = ink.y[k] | 0;
          // A cubic between its neighbours keeps wisps crisp; held between them, it can't ring.
          const s = ink.x[k] - i;
          const t = ink.y[k] - j;
          const at = j * nx + i;
          const l = i ? -1 : 0;
          const r = i < nx - 2 ? 2 : 1;
          const row = (m) => cubic(a[m + l], a[m], a[m + 1], a[m + r], s);
          b[k] = keep * cubic(row(j ? at - nx : at), row(at), row(at + nx), row(j < ny - 2 ? at + 2 * nx : at + nx), t);
        }
        one.a = b;
        one.b = a;
        for (const s of sources) if (s.on && String(s.tone) === name) within(s, cx, cy, nx, ny, 0.5, 0.5, (i, j, k) => { b[j * nx + i] += (1 - b[j * nx + i]) * k * Math.min(1, dt * 14 * (s.rate ?? 1)); });
      }
    }
    function cubic(a, b, c, d, t) {
      const v = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      const lo = b < c ? b : c;
      const hi = b < c ? c : b;
      return v < lo ? lo : v > hi ? hi : v;
    }

    // ---- smoke lines: a thread of smoke let out at one spot, split as it stretches ----
    const GAP = 7;
    const MOST = 700;
    function seed(at) { const s = { x: 0, y: 0, tone, on: true, width: 2, ...at, n: 0, p: new Float32Array(MOST * 4), q: new Float32Array(MOST * 4) }; seeds.push(s); return s; }
    const gone = (px, py) => px < -1 || py < -1 || px > w + 1 || py > h + 1;
    function drift(px, py, dt) {
      const mx = px + 0.5 * dt * flow.uAt(px, py);
      const my = py + 0.5 * dt * flow.vAt(px, py);
      return [px + dt * flow.uAt(mx, my), py + dt * flow.vAt(mx, my)];
    }
    /** Each point: x, y, how much smoke the stretch before it holds, seconds old. 0 smoke: a break before it. */
    function thread(s, dt) {
      const { p, q } = s;
      const [ax, ay] = [s.x - X, s.y - Y];
      const life = s.life ?? 14;
      let n = 0;
      const put = (x, y, m, age) => { if (n >= MOST) return; const k = n++ * 4; q[k] = x; q[k + 1] = y; q[k + 2] = m; q[k + 3] = age; };
      if (s.on) put(ax, ay, 0, 0);
      let cut = !s.on;
      for (let i = 0; i < s.n; i++) {
        const k = i * 4;
        const age = p[k + 3] + dt;
        const [x, y] = drift(p[k], p[k + 1], dt);
        if (gone(x, y) || age > life || flow.farAt(x, y) < -1.5) { cut = true; continue; }
        let m = cut ? 0 : p[k + 2];
        // The newest stretch, still growing out of the spot, fills with fresh smoke as it goes.
        const first = i === 0 && s.on;
        const [lx, ly] = n ? [q[n * 4 - 4], q[n * 4 - 3]] : [x, y];
        const far = Math.hypot(x - lx, y - ly);
        if (first) m = Math.max(far / GAP, 0.01);
        if (m > 0 && (first ? far > 60 : m * GAP < far * 0.03)) m = 0;
        if (m > 0 && far < 1.2 && i < s.n - 1 && p[k + 6] > 0 && !first) { p[k + 6] += m; continue; }
        if (m > 0 && far > GAP * 1.5) {
          const parts = Math.min(6, Math.ceil(far / GAP));
          for (let a = 1; a < parts; a++) {
            const [hx, hy] = [lx + ((x - lx) * a) / parts, ly + ((y - ly) * a) / parts];
            if (flow.farAt(hx, hy) < -1) { m = 0; break; }
            put(hx, hy, m / parts, age);
          }
          m = m ? m / parts : 0;
        }
        put(x, y, m, age);
        cut = false;
      }
      // The next frame's first point leaves from the spot itself.
      if (s.on && (!s.n || Math.hypot((q[4] ?? 1e3) - ax, (q[5] ?? 1e3) - ay) >= GAP || n < 2)) { q.copyWithin(4, 0, Math.min(n, MOST - 1) * 4); q[4] = ax; q[5] = ay; q[6] = 0.01; q[7] = 0; n = Math.min(MOST, n + 1); }
      s.p = q;
      s.q = p;
      s.n = n;
    }
    /** As if the smoke had been on for a while. */
    function prefill(s) {
      let [x, y] = [s.x - X, s.y - Y];
      s.n = 0;
      for (let i = 0; i < MOST - 80; i++) {
        const v = Math.hypot(flow.uAt(x, y), flow.vAt(x, y));
        if (v < 4 || gone(x, y) || flow.farAt(x, y) < -1.5) break;
        s.p.set([x, y, i ? 1 : 0, 0], s.n++ * 4);
        [x, y] = drift(x, y, GAP / v);
      }
    }
    function rake() {
      const n = clamp(lines || Math.round((along ? h : w) / 21), 2, 48);
      for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; seed({ x: along ? (wind[0] < 0 ? X + w : X) : X + k * w, y: along ? Y + k * h : wind[1] < 0 ? Y + h : Y, rake: true }); }
    }

    // ---- dots: specks with short tails ----
    const TAIL = 7;
    const specks = [];
    const chance = exa.random(7);
    function speck(o = { t: new Float32Array(TAIL * 2) }, fresh = false) {
      for (let tries = 0; tries < 8; tries++) { o.x = chance() * w; o.y = chance() * h; if (flow.farAt(o.x, o.y) > 2) break; }
      o.age = fresh ? chance() * 4 : 0;
      o.life = 4 + chance() * 6;
      for (let i = 0; i < TAIL; i++) { o.t[i * 2] = o.x; o.t[i * 2 + 1] = o.y; }
      return o;
    }
    let lap = 0;
    function float(dt) {
      if (!specks.length) for (let i = 0; i < clamp(dots || Math.round((w * h) / 380), 1, 900); i++) specks.push(speck(undefined, true));
      lap += dt;
      const step = lap > 0.022;
      if (step) lap = 0;
      for (const o of specks) {
        [o.x, o.y] = drift(o.x, o.y, dt);
        o.age += dt;
        if (gone(o.x, o.y) || o.age > o.life || flow.farAt(o.x, o.y) < -1) {
          const out = gone(o.x, o.y);
          speck(o);
          // What blew out comes in again upwind, so the stream stays evenly filled.
          if (out && opts.wind !== undefined) {
            const by = chance() * 24;
            if (along) o.x = wind[0] < 0 ? w - by : by; else o.y = wind[1] < 0 ? h - by : by;
            for (let i = 0; i < TAIL; i++) { o.t[i * 2] = o.x; o.t[i * 2 + 1] = o.y; }
          }
          continue;
        }
        if (step) { o.t.copyWithin(2, 0, TAIL * 2 - 2); o.t[0] = o.x; o.t[1] = o.y; }
      }
    }

    // ---- riders: parts of the author's that go where the flow takes them ----
    const riders = [];
    function ride(dt) {
      // Two can't be in one place: they nudge each other apart.
      for (let i = 0; i < riders.length; i++) for (let j = i + 1; j < riders.length; j++) {
        const [a, b] = [riders[i], riders[j]];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const room = a.r + b.r;
        if (Math.abs(dx) >= room || Math.abs(dy) >= room || !a.on || !b.on) continue;
        const long = Math.hypot(dx, dy) || 0.01;
        if (long < room) { const by = Math.min(0.5 * (room - long), 60 * dt) / long; a.x -= dx * by; a.y -= dy * by; b.x += dx * by; b.y += dy * by; }
      }
      for (const o of riders) {
        if (!o.on) continue;
        const { part, r, sink, turn } = o;
        let [x, y] = drift(o.x, o.y, dt);
        y += sink * dt;
        // Its rim meets a wall before its middle does: push it off along the way out.
        const near = flow.farAt(x, y);
        if (near < r) {
          const [ax, ay] = [flow.farAt(x + 2, y) - flow.farAt(x - 2, y), flow.farAt(x, y + 2) - flow.farAt(x, y - 2)];
          const long = Math.hypot(ax, ay);
          if (long > 0.01) { const by = Math.min(r - near, 260 * dt) / long; x += ax * by; y += ay * by; }
        }
        // Out at one end, in at the other, at a spot that's free. In a closed box it stays inside.
        const through = opts.wind !== undefined;
        if (through && (along ? (wind[0] < 0 ? x < -r : x > w + r) : wind[1] < 0 ? y < -r : y > h + r)) {
          for (let tries = 0; tries < 12; tries++) {
            if (along) { x = wind[0] < 0 ? w + r : -r; y = r + chance() * (h - 2 * r); } else { y = wind[1] < 0 ? h + r : -r; x = r + chance() * (w - 2 * r); }
            if (flow.farAt(clamp(x, 1, w - 1), clamp(y, 1, h - 1)) > r) break;
          }
        }
        // Snow that has landed, or anything a body came down on, starts again from the top (or what rises, from the floor).
        o.rest = sink && Math.hypot(x - o.x, y - o.y) < 8 * dt ? (o.rest ?? 0) + dt : 0;
        if (o.rest > 2.5 || near < -2 * r) {
          o.rest = 0;
          for (let tries = 0; tries < 12; tries++) { x = r + chance() * (w - 2 * r); y = sink ? (sink > 0 ? r : h - r) : r + chance() * (h - 2 * r); if (flow.farAt(x, y) > r) break; }
        }
        if (!through || !along) x = clamp(x, r, w - r);
        if (!through || along) y = clamp(y, r, h - r);
        if (turn) { const spin = flow.vAt(x + 4, y) - flow.vAt(x - 4, y) - flow.uAt(x, y + 4) + flow.uAt(x, y - 4); o.angle = (o.angle + (spin / 16) * dt * 57.3) % 360; }
        o.x = x;
        o.y = y;
        part.set({ x: x + X, y: y + Y, ...(turn ? { rotate: o.angle } : {}) });
        if (through) { const edge = along ? Math.min(x, w - x) : Math.min(y, h - y); part.el.style.opacity = clamp((edge + r) / (3 * r), 0, 1) * (part.props.opacity ?? 1); }
      }
    }

    // ---- painting ----
    const canvas = document.createElement("canvas");
    canvas.className = "fluid";
    canvas.setAttribute("aria-hidden", "true");
    const page = canvas.getContext("2d");
    let g = page;
    // Lines get a sheet of their own over ink or shading, so clearing them behind a word leaves what's under them.
    const sheet = document.createElement("canvas").getContext("2d");
    if (!checking) svg.before(canvas);
    let scale = 1;
    /** Drawn once while being checked, for the picture its author gets. */
    let posing = false;
    function place() {
      const k = Math.min(svg.clientWidth / exa.W, svg.clientHeight / exa.H);
      if (!(k > 0)) return;
      const crisp = Math.min(2, window.devicePixelRatio || 1);
      scale = k * crisp;
      // The picture is centred with its buttons, so it isn't always at the top of its frame.
      const at = svg.getBoundingClientRect(), frame = document.body.getBoundingClientRect();
      const [left, top] = [at.left - frame.left + (at.width - exa.W * k) / 2 + X * k, at.top - frame.top + (at.height - exa.H * k) / 2 + Y * k];
      Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${w * k}px`, height: `${h * k}px`, borderRadius: `${(opts.round ?? 12) * k}px` });
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    if (!checking) { const moved = new ResizeObserver(() => { place(); draw(); }); for (const e of [svg, document.body, document.getElementById("row")]) moved.observe(e); place(); }
    const seen = new Map();
    const rgb = (c) => { const k = String(c?.css ?? c); if (!seen.has(k)) seen.set(k, colour(c).map((v) => Math.round(v * 255))); return seen.get(k); };
    addEventListener("message", (e) => { if (e.source === parent && e.data?.type === "theme") { seen.clear(); draw(); } });
    const mix = (list, t) => { const at = clamp(t, 0, 1) * (list.length - 1); const i = Math.min(list.length - 2, at | 0); return list[i].map((v, n) => v + (list[i + 1][n] - v) * (at - i)); };
    const tiny = document.createElement("canvas");
    const t2 = tiny.getContext("2d");
    function spread(nx, ny, fill) {
      if (tiny.width !== nx || tiny.height !== ny) { tiny.width = nx; tiny.height = ny; }
      const image = t2.createImageData(nx, ny);
      fill(image.data);
      t2.putImageData(image, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(tiny, 0, 0, w, h);
    }
    const pace = () => Math.max(60, Math.hypot(...wind), ...sources.map((s) => (s.on && s.push ? Math.hypot(...s.push) * 0.7 : 0)));
    /** 0 to 1 along the field's colours. */
    function reading(x, y, v = Math.hypot(flow.uAt(x, y), flow.vAt(x, y))) {
      if (field === "pressure") return 0.5 + (0.42 * flow.pressureAt(x, y)) / (0.5 * pace() ** 2);
      if (field === "heat") return 0.5 + 0.5 * flow.heatAt(x, y);
      return v / (pace() * 1.7);
    }
    const SHADES = 10;
    const FADES = 4;
    function draw() {
      if ((checking && !posing) || !on) return;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, w, h);
      if (opts.fill) { g.fillStyle = `rgb(${rgb(opts.fill).join()})`; g.fillRect(0, 0, w, h); }
      if (early) return;
      const stops = field && FIELDS[field].stops.map(rgb);
      if (field && (field !== "speed" || shown === "none")) {
        const [nx, ny] = [flow.nx, flow.ny];
        spread(nx, ny, (data) => {
          for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k += 4) {
            const t = reading((i + 0.5) * flow.cx, (j + 0.5) * flow.cy);
            const c = mix(stops, t);
            data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2];
            data[k + 3] = field === "speed" ? 150 : 215 * clamp((Math.abs(t - 0.5) - 0.03) * 2.8, 0, 1);
          }
        });
      }
      for (const one of dyes.values()) if (one.a) {
        const c = rgb(one.tone);
        spread(ink.nx, ink.ny, (data) => { for (let k = 0; k < one.a.length; k++) { const a = one.a[k]; if (a < 0.004) continue; data[k * 4] = c[0]; data[k * 4 + 1] = c[1]; data[k * 4 + 2] = c[2]; data[k * 4 + 3] = 235 * (1 - (1 - a) ** 1.7); } });
      }
      const over = opts.fill || dyes.size || field === "heat" || field === "pressure";
      if (over) {
        g = sheet;
        if (sheet.canvas.width !== canvas.width || sheet.canvas.height !== canvas.height) { sheet.canvas.width = canvas.width; sheet.canvas.height = canvas.height; }
        g.setTransform(scale, 0, 0, scale, 0, 0);
        g.clearRect(0, 0, w, h);
      }
      g.lineJoin = "round";
      if (shown === "lines" || seeds.some((s) => !s.rake)) threads(stops);
      if (shown === "dots") tails(stops);
      if (shown !== "none" || seeds.length) clear();
      g = page;
      if (over) { g.globalAlpha = opts.fill ? clamp(since / 0.35, 0, 1) : 1; g.drawImage(sheet.canvas, 0, 0, w, h); g.globalAlpha = 1; }
    }
    /** Lines running through a word make both hard to read, so the flow thins out behind every label. */
    let words = [];
    let looked = -1e9;
    function clear() {
      const t = performance.now();
      if (t - looked > 200) {
        looked = t;
        // While it's checked the canvas isn't on the page: work out where it would be.
        const m = svg.getBoundingClientRect();
        const k = Math.min(m.width / exa.W, m.height / exa.H) || 1;
        const at = { left: m.left + (m.width - exa.W * k) / 2 + X * k, top: m.top + (m.height - exa.H * k) / 2 + Y * k };
        words = [...svg.querySelectorAll("text")].filter((e) => e.textContent.trim() && !e.dataset.pill && e.checkVisibility?.({ opacityProperty: true }) !== false).map((e) => { const b = e.getBoundingClientRect(); return [(b.left - at.left) / k, (b.top - at.top) / k, b.width / k, b.height / k]; }).filter(([x, y, bw, bh]) => bw && x < w && y < h && x + bw > 0 && y + bh > 0);
      }
      if (!words.length) return;
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000";
      // Three sizes over each other: a soft edge.
      for (const [x, y, bw, bh] of words) for (const [by, a] of [[9, 0.35], [6, 0.5], [3, 0.8]]) { g.globalAlpha = a; g.beginPath(); g.roundRect(x - by - 2, y - by + 3, bw + by * 2 + 4, bh + by * 2 - 6, bh / 2 + by); g.fill(); }
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    }
    /** Strokes of one colour and strength go down together: a few dozen strokes rather than thousands. */
    function brush() {
      const heaps = new Map();
      return {
        to(css, alpha, width) { const k = `${css}|${alpha}|${width}`; let p = heaps.get(k); if (!p) heaps.set(k, (p = new Path2D())); return p; },
        paint() { for (const [k, p] of heaps) { const [css, alpha, width] = k.split("|"); g.strokeStyle = css; g.globalAlpha = Number(alpha); g.lineWidth = Number(width); g.stroke(p); } g.globalAlpha = 1; },
      };
    }
    const shadeOf = (stops, x, y) => { const q = Math.round(clamp(reading(x, y), 0, 1) * SHADES) / SHADES; return `rgb(${mix(stops, q).map(Math.round).join()})`; };
    function threads(stops) {
      const b = brush();
      g.lineCap = "butt";
      const byField = field === "speed";
      for (const s of seeds) {
        if (s.rake && shown !== "lines") continue;
        const plain = `rgb(${rgb(s.tone).join()})`;
        const { p, n } = s;
        const life = s.life ?? 14;
        for (let from = 0; from < n; ) {
          // One unbroken piece at a time. A scrap torn off in a wake is a scratch, not a thread: it fades out by its length.
          let to = from;
          let long = 0;
          while (to + 1 < n && p[to * 4 + 6]) { to++; long += Math.hypot(p[to * 4] - p[to * 4 - 4], p[to * 4 + 1] - p[to * 4 - 3]); }
          const whole = clamp((long - 18) / 50, 0, 1);
          let last;
          if (whole > 0) for (let i = from + 1; i <= to; i++) {
            const k = i * 4;
            const [x0, y0, x1, y1] = [p[k - 4], p[k - 3], p[k], p[k + 1]];
            const thick = Math.sqrt(Math.min(1, (p[k + 2] * GAP) / Math.max(1, Math.hypot(x1 - x0, y1 - y0))));
            const strength = Math.ceil(clamp(thick * whole * Math.min(1, (life - p[k + 3]) / 3), 0, 1) * FADES) / FADES;
            if (strength <= 0) { last = undefined; continue; }
            const path = b.to(byField && s.rake ? shadeOf(stops, x1, y1) : plain, (s.rake ? 0.85 : 1) * strength, s.width);
            // From the middle of one stretch to the middle of the next, bent round the point between: no corners, and no seams while the colour lasts.
            if (path !== last) { if (i === from + 1) path.moveTo(x0, y0); else path.moveTo((p[k - 8] + x0) / 2, (p[k - 7] + y0) / 2); }
            if (i === to) { path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); path.lineTo(x1, y1); }
            else path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
            last = path;
          }
          from = to + 1;
        }
      }
      b.paint();
    }
    function tails(stops) {
      const b = brush();
      g.lineCap = "round";
      const plain = `rgb(${rgb(tone).join()})`;
      for (const o of specks) {
        const strength = Math.ceil(clamp(Math.min(o.age / 0.4, (o.life - o.age) / 0.6), 0, 1) * FADES) / FADES;
        if (strength <= 0) continue;
        const css = field === "speed" ? shadeOf(stops, o.x, o.y) : plain;
        for (const [upTo, width, a] of [[TAIL, 1.4, 0.35], [3, 2.4, 0.8]]) {
          const path = b.to(css, a * strength, width);
          path.moveTo(o.x, o.y);
          for (let i = 0; i < upTo; i++) path.lineTo(o.t[i * 2] + 0.01, o.t[i * 2 + 1]);
        }
      }
      b.paint();
    }

    // ---- one step of everything ----
    /** Wind that has just met a wing sheds one great whirl. That's true, but not what a step should open on. */
    /** Never longer than this out of sight: on a busy computer the last of it blows out in view. */
    const WAIT = 1800;
    function* settling() {
      const begun = performance.now();
      const late = (share) => !checking && performance.now() - begun > WAIT * share;
      const rough = new Flow({ w, h, cell: cell * 1.6, open, wind });
      rough.shape(bodies.filter((b) => b.on).map((b) => b.solid));
      // Real air is never perfectly even: without this a round thing's wake takes ages to start swinging.
      for (let k = 0; k < rough.v.length; k++) (along ? rough.v : rough.u)[k] += 0.08 * pace() * Math.sin(k * 0.013);
      rough.settle(120);
      for (let i = 0; i < 75 && !late(0.5); i++) { rough.step(1 / 25, 14); yield; }
      const { heat } = flow;
      flow.from(rough);
      if (heat) flow.warm();
      flow.push = feed;
      const pushed = bodies.map(() => [0, 0]);
      // Long enough for what the change of cells stirred up to blow out of the picture.
      const first = checking ? 15 : clamp(Math.round((25 * (along ? w : h)) / Math.max(60, Math.hypot(...wind))), 15, 90);
      let measured = 0;
      for (let i = 0; i < first + 30 && !late(1); i++) {
        flow.step(1 / 25, 20);
        if (i >= first) measured++;
        if (i >= first) bodies.forEach((b, n) => { if (b.solid && b.on) flow.force(b.solid).forEach((v, a) => (pushed[n][a] += v / (UNIT * 100 * 30))); });
        yield;
      }
      bodies.forEach((b, n) => (b.push = pushed[n].map((v) => (measured ? (v * 30) / measured : 0))));
    }
    let early;
    /** Seconds since it opened: over a fill, only what flows fades in. */
    let since = 1;
    function start() {
      started = true;
      reshape(0);
      flow.push = feed;
      flow.settle(120);
      if (opts.wind === undefined || opts.fresh) return opened();
      early = settling();
      if (opts.fill) draw(); else canvas.style.opacity = 0;
    }
    function opened() {
      early = undefined;
      if (opts.wind !== undefined && shown === "lines") rake();
      for (const s of seeds) prefill(s);
      canvas.style.opacity = 1;
      since = 0;
    }
    let owed = 0;
    let slow = 0;
    let still = 0;
    function step(dt) {
      if (!on) return;
      // The check jumps a slider to its end, and reads what follows a second later: a jolt isn't what that setting does.
      if (checking && moved && still > 20) started = false;
      still = moved ? 0 : still + 1;
      if (!started) start();
      if (early && checking) return;
      if (early) {
        // A little each frame, so the window never freezes. If something in it is already on the move, there's nothing to wait for.
        if (moved) { flow.push = feed; opened(); return; }
        const t0 = performance.now();
        while (performance.now() - t0 < 20) if (early.next().done) { opened(); break; }
        return;
      }
      for (const b of bodies) if (b.at.spin) { b.turned = (b.turned + b.at.spin * 360 * dt) % 360; b.handle.group.set({ rotate: b.at.rotate + b.turned }); }
      owed += dt;
      const t0 = performance.now();
      if (owed > 0.0135) {
        const each = Math.min(owed, 1 / 25);
        reshape(each);
        flow.step(each, 20);
        if (!checking) dye(each);
        for (const b of bodies) if (b.solid && b.on) {
          const f = flow.force(b.solid);
          const ease = 1 - Math.exp(-each / (checking ? 1 : 0.35));
          f.forEach((v, n) => (b.push[n] += (v / (UNIT * 100) - b.push[n]) * ease));
        }
        owed = 0;
        // A slower computer gets larger cells rather than a stutter.
        const cost = performance.now() - t0;
        slow = cost > 10 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 40 && cell < 9 && !checking) { slow = 0; cell *= 1.3; const old = flow; flow = make(cell).from(old); moved = true; reshape(0); }
      }
      ride(dt);
      since += dt;
      if (checking) return;
      if (shown === "lines" || seeds.length) for (const s of seeds) thread(s, dt);
      if (shown === "dots") float(dt);
      draw();
    }
    let spent = 0;
    exa.loop((dt) => { const t0 = performance.now(); step(dt); spent += performance.now() - t0; });

    // ---- stirring by hand ----
    if (stir) {
      svg.style.touchAction = "none";
      const to = (e) => { const p = point(e); return [p.x, p.y]; };
      svg.addEventListener("pointerdown", safely((e) => { if (e.target.closest?.(".hot")) return; const [x, y] = to(e); if (x < X || y < Y || x > X + w || y > Y + h) return; hand = { x, y, r: 22, on: true, t: performance.now() }; svg.setPointerCapture(e.pointerId); }));
      svg.addEventListener("pointermove", safely((e) => { if (!hand) return; const [x, y] = to(e); const t = performance.now(); const dt = Math.max(0.008, (t - hand.t) / 1000); hand.push = windOf([(x - hand.x) / dt, (y - hand.y) / dt]); Object.assign(hand, { x, y, t }); }));
      for (const n of ["pointerup", "pointercancel"]) svg.addEventListener(n, () => (hand = undefined));
    }

    const f = {
      body, source,
      /** Something that stays put: ground, a pipe, a room's walls. Points are places in the picture. */
      wall: (points, look = {}) => body({ x: 0, y: 0, points, fill: "silver", ...look }),
      /** Parts that float along: cells, boats, leaves, snow. Each starts where it was drawn. */
      carry(parts, { r, sink = 0, turn = false } = {}) {
        const mine = [parts].flat().map((part) => {
          const { x, y } = part?.props ?? {};
          if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("f.carry needs parts placed by x and y: circles, cars, people or groups");
          return { part, x: x - X, y: y - Y, r: r ?? part.props.r ?? 6, sink, turn, on: true, angle: part.props.rotate ?? 0 };
        });
        riders.push(...mine);
        if (riders.length > 400) throw new Error("At most 400 parts can ride a fluid: use show:\"dots\" for more");
        const handle = { set(next) { for (const o of mine) Object.assign(o, next); return handle; }, show(yes = true) { for (const o of mine) { o.on = yes; o.part.show(yes); } return handle; } };
        return handle;
      },
      /** A thread of smoke let out at a spot. */
      smoke(at = {}) {
        const s = seed({ x: X + 20, y: Y + h / 2, tone: "accent2", width: 3.5, ...at });
        if (started && !early) prefill(s);
        const handle = { set(next) { Object.assign(s, next); return handle; }, show(yes = true) { s.on = yes; return handle; } };
        return handle;
      },
      wind(v) {
        const next = windOf(v);
        const was = Math.hypot(...wind);
        wind = next;
        flow.wind = [...next];
        // The whole stream takes on a new speed at once, as it would from a fan a moment ago.
        const by = was > 1 ? Math.hypot(...next) / was : 0;
        if (by && started) { for (let k = 0; k < flow.u.length; k++) { flow.u[k] *= by; flow.v[k] *= by; } } else if (started) { flow.u.fill(next[0]); flow.v.fill(next[1]); }
        return f;
      },
      at(x, y) { const [px, py] = [x - X, y - Y]; const [vx, vy] = [flow.uAt(px, py), flow.vAt(px, py)]; return { vx, vy, speed: Math.hypot(vx, vy), pressure: flow.pressureAt(px, py) / UNIT, heat: flow.heatAt(px, py) }; },
      color(name) {
        if (name && !FIELDS[name]) throw new Error(`f.color: ${Object.keys(FIELDS).join(", ")}, or nothing for none`);
        if (name === field) return f;
        field = name || undefined;
        if (field === "heat") flow.warm();
        fieldParts.forEach((p) => p.remove());
        fieldParts = [];
        if (!field || !key) return f;
        const { stops, ends } = FIELDS[field];
        const at = typeof key === "object" ? key : { x: X + 14, y: Y + h - 14 };
        const first = exa.text(ends[0], { x: at.x, y: at.y, size: 11.5, tone: "text" });
        const long = ends[0].length * 6.9 + 10;
        fieldParts = [exa.rect({ x: at.x - 8, y: at.y - 11, w: long + 72 + ends[1].length * 6.4 + 14, h: 22, r: 11, fill: "panel", opacity: 0.88 }), first.front(), exa.rect({ x: at.x + long, y: at.y - 4, w: 64, h: 8, r: 4, fill: stops, stroke: "axis", width: 0.75 }), exa.text(ends[1], { x: at.x + long + 72, y: at.y, size: 11.5, tone: "text" })];
        return f;
      },
      show(what = true) {
        if (typeof what === "string") { if (!SHOWS.includes(what)) throw new Error(`f.show: ${SHOWS.join(", ")}, true or false`); shown = what; if (started && !early && what === "lines" && opts.wind !== undefined && !seeds.some((s) => s.rake)) { rake(); for (const s of seeds) if (s.rake) prefill(s); } }
        else { on = !!what; canvas.style.display = on ? "" : "none"; for (const b of bodies) b.handle.group.show(on && b.on); fieldParts.forEach((p) => p.show(on)); }
        return f;
      },
      /** Starts over: still, or with the wind just arrived, and no ink. */
      reset() { flow.reset(); for (const d of dyes.values()) d.a = d.b = null; specks.length = 0; started = false; early = undefined; for (let i = seeds.length - 1; i >= 0; i--) if (seeds[i].rake) seeds.splice(i, 1); moved = true; for (const b of bodies) { b.push = [0, 0]; b.was = undefined; } return f; },
    };
    layers.push({
      /** In the check: a slice of the warm-up, and whether there's more to come. */
      settling() { if (!early) return false; const t0 = performance.now(); while (early && performance.now() - t0 < 10) if (early.next().done) opened(); spent += performance.now() - t0; return !!early; },
      shot: () => { if (!on) return undefined; place(); posing = true; looked = -1e9; try { if (shown === "dots") for (let i = 0; i < 40; i++) float(1 / 30); draw(); } finally { posing = false; } return { canvas, at: { x: X, y: Y, w, h } }; },
      spent: () => spent,
      colours: () => (on ? [...(shown === "none" ? [] : field === "speed" ? FIELDS.speed.stops : [tone]), ...(field ? FIELDS[field].stops : []), ...[...dyes.values()].map((d) => d.tone), ...seeds.map((s) => s.tone)] : []),
      kind: () => (on ? `fluid ${shown} ${field ?? ""} ${sources.filter((s) => s.on).length} ${seeds.filter((s) => s.on && !s.rake).length} ${bodies.filter((b) => b.on).length}` : ""),
      setting: () => (on ? JSON.stringify([shown, field, wind, sources, bodies.map((b) => [b.at, b.on]), seeds.filter((s) => !s.rake).map((s) => [s.x, s.y, s.on])]) : ""),
      box: () => { const m = svg.getBoundingClientRect(); const k = Math.min(m.width / exa.W, m.height / exa.H); const [l, t] = [m.left + (m.width - exa.W * k) / 2 + X * k, m.top + (m.height - exa.H * k) / 2 + Y * k]; return on ? new DOMRect(l, t, w * k, h * k) : new DOMRect(); },
    });
    return f;
  };
});
