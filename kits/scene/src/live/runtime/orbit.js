// exa.orbit: gravity round a planet, in km and seconds. Tested against the exact two-body results (kits/scene/test/orbit.test.ts).
__EXA_KIT__((exa) => {
  const BODIES = {
    earth: { radius: 6371, mu: 398600.4418, name: "Earth" },
    moon: { radius: 1737.4, mu: 4902.8, name: "Moon" },
    mars: { radius: 3389.5, mu: 42828.37, name: "Mars" },
    sun: { radius: 695700, mu: 1.32712e11, name: "Sun" },
  };
  exa.orbit = ({ body = "earth", altitude = 400, speed } = {}) => {
    const b = typeof body === "string" ? BODIES[body] : body;
    if (!b || !(b.radius > 0) || !(b.mu > 0)) throw new Error(`exa.orbit body: ${Object.keys(BODIES).join(", ")}, or {radius: km, mu: km³/s²}`);
    const about = {
      radius: b.radius,
      name: b.name ?? "planet",
      /** Speed for a circular orbit, km/s. */
      circular: (alt = o.start.altitude) => Math.sqrt(b.mu / (b.radius + alt)),
      escape: (alt = o.start.altitude) => Math.sqrt((2 * b.mu) / (b.radius + alt)),
      /** One lap of a circular orbit, in seconds. */
      period: (alt = o.start.altitude) => 2 * Math.PI * Math.sqrt((b.radius + alt) ** 3 / b.mu),
      /** Pull of gravity there, m/s². */
      gravityAt: (alt) => (b.mu / (b.radius + alt) ** 2) * 1000,
    };
    let on = true;
    const pull = (x, y) => { if (!on) return [0, 0]; const k = -b.mu / Math.hypot(x, y) ** 3; return [k * x, k * y]; };
    function rk4(s, h) {
      const d = ([x, y, vx, vy]) => { const [ax, ay] = pull(x, y); return [vx, vy, ax, ay]; };
      const plus = (a, k, f) => a.map((v, i) => v + k[i] * f);
      const k1 = d(s);
      const k2 = d(plus(s, k1, h / 2));
      const k3 = d(plus(s, k2, h / 2));
      const k4 = d(plus(s, k3, h));
      return s.map((v, i) => v + ((k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) * h) / 6);
    }
    /** Moves a state on, stopping at the ground. */
    function move(s, seconds) {
      let left = seconds;
      let used = 0;
      while (left > 1e-9) {
        const r = Math.hypot(s[0], s[1]);
        const h = Math.min(left, Math.max(0.05, Math.min(20, 0.01 * Math.sqrt(r ** 3 / b.mu))));
        const next = rk4(s, h);
        if (Math.hypot(next[0], next[1]) < b.radius) {
          let [lo, hi] = [0, h];
          for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; const m = rk4(s, mid); if (Math.hypot(m[0], m[1]) < b.radius) hi = mid; else lo = mid; }
          return { s: rk4(s, lo), used: used + lo, hit: true };
        }
        s = next;
        used += h;
        left -= h;
      }
      return { s, used, hit: false };
    }
    let s;
    const o = {
      ...about,
      start: { altitude, speed },
      /** Back to the top of the picture, moving to the right. */
      reset(next = {}) {
        Object.assign(o.start, next);
        const v = o.start.speed ?? Math.sqrt(b.mu / (b.radius + o.start.altitude));
        if (!Number.isFinite(v) || !(o.start.altitude >= 0)) throw new Error("exa.orbit needs a finite speed and an altitude of 0 or more (km)");
        s = [0, b.radius + o.start.altitude, v, 0];
        o.time = 0;
        o.landed = false;
        o.turned = 0;
        on = true;
        /** Where it has been, km. */
        o.track = [[s[0], s[1]]];
        return o;
      },
      /** Switches gravity itself off or on from here: with none it really does fly straight. reset() brings it back. */
      pull(yes = true) { on = !!yes; return o; },
      /** Moves on by this many seconds of real time. */
      advance(seconds) {
        if (o.landed || !(seconds > 0)) return o;
        const a0 = Math.atan2(s[0], s[1]);
        const n = Math.max(1, Math.ceil(seconds / 60));
        for (let i = 0, a = a0; i < n && !o.landed; i++) {
          const m = move(s, seconds / n);
          s = m.s;
          if (o.track.push([s[0], s[1]]) > 4000) o.track.splice(0, 2000);
          o.time += m.used;
          o.landed = m.hit;
          const now = Math.atan2(s[0], s[1]);
          let turn = now - a;
          if (turn > Math.PI) turn -= 2 * Math.PI;
          if (turn < -Math.PI) turn += 2 * Math.PI;
          o.turned += turn;
          a = now;
        }
        return o;
      },
      get x() { return s[0]; },
      /** Up is positive. */
      get y() { return s[1]; },
      get vx() { return s[2]; },
      get vy() { return s[3]; },
      get speed() { return Math.hypot(s[2], s[3]); },
      get altitude() { return o.landed ? 0 : Math.hypot(s[0], s[1]) - b.radius; },
      get gravity() { return on ? (b.mu / (s[0] ** 2 + s[1] ** 2)) * 1000 : 0; },
      /** Laps so far. */
      get laps() { return Math.abs(o.turned) / (2 * Math.PI); },
      /** Distance along the ground from the start, km. */
      get downrange() { return Math.abs(o.turned) * b.radius; },
      /** Where it goes over the next `seconds`: [[x, y], …] km. {gravity: false} for where it would go without any. */
      path(seconds, { points = 120, gravity = on } = {}) {
        const was = on;
        on = gravity;
        const out = [[s[0], s[1]]];
        let at = s;
        for (let i = 0; i < points; i++) { const m = move(at, seconds / points); at = m.s; out.push([at[0], at[1]]); if (m.hit) break; }
        on = was;
        return out;
      },
      /** Over the next `seconds`: where it goes, where it would go with no gravity, and how far gravity pulled it off that line (km). */
      fall(seconds) {
        const to = move(s, seconds).s;
        const straight = [s[0] + s[2] * seconds, s[1] + s[3] * seconds];
        return { to: [to[0], to[1]], straight, distance: Math.hypot(to[0] - straight[0], to[1] - straight[1]) };
      },
    };
    return o.reset();
  };

  /** Draws an orbit to scale: the planet, its craft and trail. size is the planet's radius in px. */
  exa.orbitView = (orbit, { x = 250, y = 205, size = 135, trail = true, label = "", arrows = false } = {}) => {
    const k = size / orbit.radius;
    const px = (a) => x + a * k;
    const py = (b) => y - b * k;
    exa.circle({ x, y, r: size, fill: "accentSoft", stroke: "axis", width: 1.5 });
    exa.text(orbit.name, { x, y, tone: "muted", align: "center", halo: false });
    const line = exa.path({ points: [], tone: "accent", width: 2, opacity: 0.55 });
    const pull = arrows ? exa.arrow({ x1: 0, y1: 0, x2: 0, y2: 0, tone: "accent2" }) : undefined;
    const go = arrows ? exa.arrow({ x1: 0, y1: 0, x2: 0, y2: 0, tone: "ink" }) : undefined;
    const pullName = arrows ? exa.text("gravity", { x: 0, y: 0, tone: "accent2", size: 12, halo: false, align: "center" }) : undefined;
    const goName = arrows ? exa.text("speed", { x: 0, y: 0, tone: "text", size: 12, align: "center" }) : undefined;
    const craft = exa.group({});
    exa.rect({ in: craft, x: -11, y: -2.5, w: 22, h: 5, r: 1.5, fill: "accent" });
    exa.rect({ in: craft, x: -3.5, y: -5, w: 7, h: 10, r: 2.5, fill: "accent", stroke: "panel", width: 1 });
    const tag = label ? exa.text(label, { x: 0, y: 0, bold: true, align: "center" }) : undefined;
    const pts = [];
    const drop = exa.group({}).show(false);
    const straight = exa.line({ in: drop, x1: 0, y1: 0, x2: 0, y2: 0, stroke: "muted", width: 1.75, dash: true });
    const down = exa.arrow({ in: drop, x1: 0, y1: 0, x2: 0, y2: 0, tone: "accent" });
    const straightName = exa.text("without gravity", { in: drop, x: 0, y: 0, size: 12, tone: "muted" });
    const downName = exa.text("", { in: drop, x: 0, y: 0, size: 12, tone: "accent", bold: true });
    let dropped = false;
    const named = { name: true, speed: true, gravity: true };
    const view = {
      px, py,
      /** Leaves out what a step doesn't need: {name, speed, gravity}, each true or false. */
      show(what) { Object.assign(named, what); return view.draw(); },
      /** Call after advance() or reset(). */
      draw() {
        const [cx, cy] = [px(orbit.x), py(orbit.y)];
        const [ux, uy] = [(cx - x) / Math.hypot(cx - x, cy - y), (cy - y) / Math.hypot(cx - x, cy - y)];
        // From the orbit's own record, so a jump of an hour still draws the curve it flew.
        if (trail) {
          pts.length = 0;
          for (const [a, b] of orbit.track) {
            const [tx, ty] = [px(a), py(b)];
            const end = pts.at(-1);
            if (!end || Math.hypot(end[0] - tx, end[1] - ty) > 2) pts.push([tx, ty]);
          }
          pts.push([cx, cy]);
        }
        if (trail) line.set({ points: pts });
        // Its name leaves with it.
        const inside = cx > 0 && cx < exa.W && cy > 0 && cy < exa.H;
        if (!dropped) tag?.show(inside && named.name);
        craft.set({ x: cx, y: cy, rotate: ((orbit.speed > 0.01 && !orbit.landed ? Math.atan2(-orbit.vy, orbit.vx) : Math.atan2(uy, ux) + Math.PI / 2) * 180) / Math.PI });
        const far = Math.hypot(cx - x, cy - y) + 20 + Math.abs(ux) * label.length * 3.2; // words are wide, so stand further off to the side
        const edge = 24 + label.length * 3;
        const tx = exa.clamp(x + ux * far, edge, exa.W - edge);
        // Held back by the edge it would land on the craft: go above it instead.
        const near = Math.abs(tx - cx) < label.length * 4 + 12 && Math.abs(y + uy * far - cy) < 20;
        tag?.set({ x: tx, y: exa.clamp(near ? cy - 26 : y + uy * far, 10, exa.H - 10) });
        if (arrows) {
          const g = (30 * orbit.gravity) / orbit.gravityAt(0);
          pull.set({ x1: cx - ux * 8, y1: cy - uy * 8, x2: cx - ux * (8 + g), y2: cy - uy * (8 + g) });
          const [nx, ny] = [-uy, ux];
          pullName.set({ x: cx - ux * (12 + g * 0.6) - nx * 30, y: cy - uy * (12 + g * 0.6) - ny * 14 });
          pullName.show(orbit.gravity > 0 && inside && named.gravity);
          pull.show(named.gravity);
          go.show(named.speed);
          const v = orbit.landed ? 0 : (34 * orbit.speed) / orbit.circular(0);
          const s = orbit.speed || 1;
          const [vx, vy] = [orbit.vx / s, -orbit.vy / s];
          go.set({ x1: cx + vx * 14, y1: cy + vy * 14, x2: cx + vx * (14 + v), y2: cy + vy * (14 + v) });
          goName.set({ x: exa.clamp(cx + vx * (34 + v), 20, exa.W - 20), y: exa.clamp(cy + vy * (30 + v), 10, exa.H - 10) }).show(v > 3 && !dropped && inside && named.speed);
        }
        return view;
      },
      /** Shows, from where it is now, the straight line it would follow and how far gravity pulls it off that line. 0 hides it. */
      fall(seconds) {
        dropped = seconds > 0 && !orbit.landed;
        drop.show(dropped);
        tag?.show(true);
        if (dropped) {
          const f = orbit.fall(seconds);
          const [ax, ay, bx, by, cx, cy] = [px(orbit.x), py(orbit.y), px(f.straight[0]), py(f.straight[1]), px(f.to[0]), py(f.to[1])];
          straight.set({ x1: ax, y1: ay, x2: bx, y2: by });
          down.set({ x1: bx, y1: by, x2: cx, y2: cy });
          const minutes = exa.format(seconds / 60, seconds % 60 ? 1 : 0);
          const words = `falls ${exa.format(f.distance)} km`;
          const line = `${minutes} min without gravity`;
          // Beside the arrow, on the side with room.
          const left = Math.max(bx, cx) + 12 + Math.max(line.length, words.length) * 6 > exa.W || (bx < x && orbit.time > 0);
          // Its own name would sit among these once it has moved round.
          tag?.show(orbit.time === 0);
          const side = left ? { x: Math.min(bx, cx) - 12, align: "right" } : { x: Math.max(bx, cx) + 12, align: "left" };
          // No room beside it: against the edge, clear of the lines.
          const wide = line.length * 6 + 8;
          const tight = left && side.x < wide;
          if (tight) Object.assign(side, { x: 8, align: "left" });
          const up = tight ? (ay > by ? -26 : 20) : 0;
          straightName.set({ ...side, y: by - 4 + up, text: line });
          downName.set({ ...side, y: tight ? by + 12 + up : Math.abs(cy - by) < 22 ? by + 14 : (by + cy) / 2 + 6, text: words });
        }
        return view.draw();
      },
    };
    return view.draw();
  };
});
