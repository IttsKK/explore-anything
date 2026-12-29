// The moving fluid itself: air, water, smoke, heat. No drawing here (fluid.js does that), so it can be tested alone.
// An incompressible flow on a grid of cells, with speeds kept on the cells' walls. Things in the way close off a
// smooth share of each wall rather than whole cells, so a slanted or round surface isn't a staircase.
// Lengths are the picture's pixels, times are seconds. The loops are plain on purpose: they run every frame.
(() => {
  "use strict";
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  /** How hard fluid at a heat of 1 is pushed up, px/s². */
  const LIFT = 240;

  class Flow {
    /** w×h pixels in cells about `cell` wide. `open`: the sides fluid can cross; the rest are walls. `wind`: how fast it comes in. */
    constructor({ w, h, cell = 5, open = {}, wind = [0, 0] }) {
      const nx = (this.nx = Math.max(8, Math.round(w / cell)));
      const ny = (this.ny = Math.max(8, Math.round(h / cell)));
      this.w = w;
      this.h = h;
      this.cx = w / nx;
      this.cy = h / ny;
      this.open = { left: false, right: false, top: false, bottom: false, ...open };
      this.wind = [...wind];
      // u sits on each cell's left wall, v on its top wall: one spare row and column.
      const sx = (this.sx = nx + 1);
      const n = sx * (ny + 1);
      for (const k of ["u", "v", "u0", "v0", "p", "div", "diag", "su", "sv", "spare", "gu", "gv", "far"]) this[k] = new Float32Array(n);
      /** How open each wall is, 0 to 1. */
      this.au = new Float32Array(n).fill(1);
      this.av = new Float32Array(n).fill(1);
      this.known = new Uint8Array(n);
      this.bodies = [];
      this.reset();
      this.shape();
    }

    reset() {
      this.u.fill(this.wind[0]);
      this.v.fill(this.wind[1]);
      this.p.fill(0);
      this.heat?.fill(0);
      this.time = 0;
    }

    /** Starts keeping track of warmth: above 0 rises, below 0 sinks. */
    warm() { return (this.heat ??= new Float32Array(this.u.length)); }

    /**
     * What's in the way. A body has box [x1, y1, x2, y2], far(x, y) → pixels outside it (negative inside),
     * at(x, y) → how fast its surface moves there, and grip: 0 lets fluid slide along it, 1 drags it along.
     */
    shape(bodies = this.bodies) {
      this.bodies = bodies;
      /** Pixels from the nearest surface at each corner, negative inside: what floats along keeps out of bodies with it. */
      const all = this.far.fill(1e4);
      const { nx, ny, sx, cx, cy, au, av, su, sv, gu, gv, open, diag } = this;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const k = j * sx + i;
        au[k] = (i === 0 && !open.left) || (i === nx && !open.right) ? 0 : 1;
        av[k] = (j === 0 && !open.top) || (j === ny && !open.bottom) ? 0 : 1;
        su[k] = sv[k] = gu[k] = gv[k] = 0;
      }
      // Thinner than a cell (a trailing edge, a sail) still has to stop the fluid, so everything gets a little skin.
      const skin = 0.5 * Math.min(cx, cy);
      const share = (a, b) => (a >= 0 && b >= 0 ? 1 : a < 0 && b < 0 ? 0 : a < 0 ? b / (b - a) : a / (a - b));
      for (const body of bodies) {
        const [i1, i2] = [clamp(Math.floor(body.box[0] / cx) - 1, 0, nx), clamp(Math.ceil(body.box[2] / cx) + 1, 0, nx)];
        const [j1, j2] = [clamp(Math.floor(body.box[1] / cy) - 1, 0, ny), clamp(Math.ceil(body.box[3] / cy) + 1, 0, ny)];
        const wide = i2 - i1 + 2;
        const far = new Float32Array(wide * (j2 - j1 + 2));
        for (let j = j1; j <= j2 + 1; j++) for (let i = i1; i <= i2 + 1; i++) {
          const d = body.far(i * cx, j * cy);
          far[(j - j1) * wide + i - i1] = d - skin;
          if (i <= nx && j <= ny && d < all[j * sx + i]) all[j * sx + i] = d;
        }
        for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
          const k = j * sx + i;
          const q = (j - j1) * wide + i - i1;
          const a = share(far[q], far[q + wide]);
          const b = share(far[q], far[q + 1]);
          if (a < 1) { if (a < au[k]) au[k] = a < 0.03 ? 0 : a; su[k] = body.at ? body.at(i * cx, (j + 0.5) * cy)[0] : 0; gu[k] = body.grip ?? 0; }
          if (b < 1) { if (b < av[k]) av[k] = b < 0.03 ? 0 : b; sv[k] = body.at ? body.at((i + 0.5) * cx, j * cy)[1] : 0; gv[k] = body.grip ?? 0; }
        }
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * sx + i;
        diag[k] = au[k] + au[k + 1] + av[k] + av[k + sx];
      }
      this.shut = this.closed();
    }

    /** Nothing gets from where the wind comes in to a way out: a closed valve stops the whole stream, on both sides. */
    closed() {
      const { nx, ny, sx, au, av, open, wind } = this;
      const comes = [open.left && wind[0] > 0, open.right && wind[0] < 0, open.top && wind[1] > 0, open.bottom && wind[1] < 0];
      if (!comes.some(Boolean)) return false;
      const seen = new Uint8Array(sx * ny);
      const next = [];
      const visit = (i, j) => { const k = j * sx + i; if (!seen[k]) { seen[k] = 1; next.push(k); } };
      for (let j = 0; j < ny; j++) { if (comes[0] && au[j * sx]) visit(0, j); if (comes[1] && au[j * sx + nx]) visit(nx - 1, j); }
      for (let i = 0; i < nx; i++) { if (comes[2] && av[i]) visit(i, 0); if (comes[3] && av[ny * sx + i]) visit(i, ny - 1); }
      while (next.length) {
        const k = next.pop();
        const i = k % sx;
        const j = (k - i) / sx;
        if ((i === 0 && open.left && !comes[0] && au[k]) || (i === nx - 1 && open.right && !comes[1] && au[k + 1]) || (j === 0 && open.top && !comes[2] && av[k]) || (j === ny - 1 && open.bottom && !comes[3] && av[k + sx])) return false;
        if (i > 0 && au[k]) visit(i - 1, j);
        if (i < nx - 1 && au[k + 1]) visit(i + 1, j);
        if (j > 0 && av[k]) visit(i, j - 1);
        if (j < ny - 1 && av[k + sx]) visit(i, j + 1);
      }
      return true;
    }

    /** A value of one of the grids at any point, between the four nearest. x and y in cells. */
    sample(f, x, y, mx, my) {
      const a = x < 0 ? 0 : x > mx ? mx : x;
      const b = y < 0 ? 0 : y > my ? my : y;
      const i = a >= mx ? mx - 1 : a | 0;
      const j = b >= my ? my - 1 : b | 0;
      const s = a - i;
      const t = b - j;
      const k = j * this.sx + i;
      const m = k + this.sx;
      return (f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[m] * (1 - s) + f[m + 1] * s) * t;
    }
    uAt(x, y) { return this.sample(this.u, x / this.cx, y / this.cy - 0.5, this.nx, this.ny - 1); }
    vAt(x, y) { return this.sample(this.v, x / this.cx - 0.5, y / this.cy, this.nx - 1, this.ny); }
    pAt(x, y) { return this.sample(this.p, x / this.cx - 0.5, y / this.cy - 0.5, this.nx - 1, this.ny - 1); }
    heatAt(x, y) { return this.heat ? this.sample(this.heat, x / this.cx - 0.5, y / this.cy - 0.5, this.nx - 1, this.ny - 1) : 0; }

    farAt(x, y) { return this.sample(this.far, x / this.cx, y / this.cy, this.nx, this.ny); }
    /** Pressure over density, px²/s². */
    pressureAt(x, y) { return this.dt ? (this.pAt(x, y) * this.cx) / this.dt : 0; }

    /** Carries on from another grid of the same picture, finer or coarser. */
    from(old) {
      const { nx, ny, sx, cx, cy } = this;
      if (old.heat) this.warm();
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const k = j * sx + i;
        this.u[k] = old.uAt(i * cx, (j + 0.5) * cy);
        this.v[k] = old.vAt((i + 0.5) * cx, j * cy);
        if (old.heat) this.heat[k] = old.heatAt((i + 0.5) * cx, (j + 0.5) * cy);
      }
      this.time = old.time;
      this.push = old.push;
      return this;
    }

    /**
     * Carries a grid along with the flow, then puts back most of what the averaging smeared (there and
     * back again: whatever comes home changed is smear). ox, oy: where in its cell this grid's values sit.
     */
    carry(from, out, ox, oy, mx, my, dt) {
      const { sx, u0, v0, spare, nx, ny } = this;
      const kx = dt / this.cx;
      const ky = dt / this.cy;
      for (let j = 0; j <= my; j++) for (let i = 0; i <= mx; i++) {
        const x = i + ox;
        const y = j + oy;
        const a = this.sample(u0, x, y - 0.5, nx, ny - 1);
        const b = this.sample(v0, x - 0.5, y, nx - 1, ny);
        const hx = x - 0.5 * kx * a;
        const hy = y - 0.5 * ky * b;
        const px = x - kx * this.sample(u0, hx, hy - 0.5, nx, ny - 1);
        const py = y - ky * this.sample(v0, hx - 0.5, hy, nx - 1, ny);
        spare[j * sx + i] = this.sample(from, px - ox, py - oy, mx, my);
      }
      for (let j = 0; j <= my; j++) for (let i = 0; i <= mx; i++) {
        const k = j * sx + i;
        const a = kx * this.sample(u0, i + ox, j + oy - 0.5, nx, ny - 1);
        const b = ky * this.sample(v0, i + ox - 0.5, j + oy, nx - 1, ny);
        const fixed = spare[k] + 0.5 * (from[k] - this.sample(spare, i + a, j + b, mx, my));
        const g = i - a;
        const h = j - b;
        const m = (h < 0 ? 0 : h >= my ? my - 1 : h | 0) * sx + (g < 0 ? 0 : g >= mx ? mx - 1 : g | 0);
        const c1 = from[m];
        const c2 = from[m + 1];
        const c3 = from[m + sx];
        const c4 = from[m + sx + 1];
        const lo1 = c1 < c2 ? c1 : c2;
        const lo2 = c3 < c4 ? c3 : c4;
        const hi1 = c1 > c2 ? c1 : c2;
        const hi2 = c3 > c4 ? c3 : c4;
        const lo = lo1 < lo2 ? lo1 : lo2;
        const hi = hi1 > hi2 ? hi1 : hi2;
        out[k] = fixed < lo ? lo : fixed > hi ? hi : fixed;
      }
    }

    /** Finds the pressure that makes what flows into every cell flow out again. It starts from the last answer, so few rounds are enough. */
    settle(rounds) {
      const { nx, ny, sx, u, v, au, av, su, sv, p, div, diag, wind, open } = this;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * sx + i;
        const r = k + 1;
        const d = k + sx;
        div[k] = au[r] * u[r] + (1 - au[r]) * su[r] - au[k] * u[k] - (1 - au[k]) * su[k] + av[d] * v[d] + (1 - av[d]) * sv[d] - av[k] * v[k] - (1 - av[k]) * sv[k];
      }
      // Where the wind blows in, its speed is given and doesn't answer to pressure.
      const inL = open.left && wind[0] > 0;
      const inR = open.right && wind[0] < 0;
      const inT = open.top && wind[1] > 0;
      const inB = open.bottom && wind[1] < 0;
      // With no way out, pressure is only known up to a constant: hold the middle at 0.
      const sealed = !(open.left || open.right || open.top || open.bottom);
      for (let round = 0; round < rounds; round++) for (let odd = 0; odd < 2; odd++) for (let j = 0; j < ny; j++) for (let i = (j + odd) & 1; i < nx; i += 2) {
        const k = j * sx + i;
        let d = diag[k];
        let sum = 0;
        if (i > 0) sum += au[k] * p[k - 1]; else if (inL) d -= au[k];
        if (i < nx - 1) sum += au[k + 1] * p[k + 1]; else if (inR) d -= au[k + 1];
        if (j > 0) sum += av[k] * p[k - sx]; else if (inT) d -= av[k];
        if (j < ny - 1) sum += av[k + sx] * p[k + sx]; else if (inB) d -= av[k + sx];
        if (d > 0.01) p[k] += 1.86 * ((sum - div[k]) / d - p[k]);
      }
      if (sealed) {
        let mean = 0;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) mean += p[j * sx + i];
        mean /= nx * ny;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) p[j * sx + i] -= mean;
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
        const k = j * sx + i;
        if (!au[k]) u[k] = su[k];
        else if (i === 0) { if (!inL) u[k] -= p[k]; } else if (i === nx) { if (!inR) u[k] += p[k - 1]; } else u[k] -= p[k] - p[k - 1];
      }
      for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * sx + i;
        if (!av[k]) v[k] = sv[k];
        else if (j === 0) { if (!inT) v[k] -= p[k]; } else if (j === ny) { if (!inB) v[k] += p[k - sx]; } else v[k] -= p[k] - p[k - sx];
      }
      this.coat(u, au, su, this.gu, nx, ny - 1);
      this.coat(v, av, sv, this.gv, nx - 1, ny);
    }
    /** Speeds just inside a body, so what passes is carried along its surface instead of stopping dead on it. */
    coat(f, a, s, g, mx, my) {
      const { sx, known } = this;
      for (let k = 0; k < f.length; k++) known[k] = a[k] ? 1 : 0;
      for (let round = 2; round < 4; round++) for (let j = 1; j < my; j++) for (let i = 1; i < mx; i++) {
        const k = j * sx + i;
        if (known[k]) continue;
        let sum = 0;
        let n = 0;
        for (let q = 0; q < 4; q++) {
          const m = q === 0 ? k - 1 : q === 1 ? k + 1 : q === 2 ? k - sx : k + sx;
          if (known[m] && known[m] < round) { sum += f[m]; n++; }
        }
        if (n) { f[k] = (sum / n) * (1 - g[k]) + s[k] * g[k]; known[k] = round; }
      }
    }

    /**
     * Whirls too small for the cells still take energy out of the big ones (Smagorinsky's model). Without it
     * a stalled wing's whirls grow so strong that they hold it up.
     */
    churn(dt) {
      const { u, v, u0, v0, nx, ny, sx, cx, far } = this;
      u0.set(u);
      v0.set(v);
      for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const k = j * sx + i;
        if (far[k] < cx * 1.5) continue;
        const turn = 0.5 * Math.abs(u0[k + sx] - u0[k - sx] - v0[k + 1] + v0[k - 1]);
        const by = Math.min(0.2, (0.3 * turn * dt) / cx);
        u[k] += by * (u0[k - 1] + u0[k + 1] + u0[k - sx] + u0[k + sx] - 4 * u0[k]);
        v[k] += by * (v0[k - 1] + v0[k + 1] + v0[k - sx] + v0[k + sx] - 4 * v0[k]);
      }
    }

    step(dt, rounds = 20) {
      const { u, v, u0, v0, nx, ny, sx, wind, open, heat } = this;
      const [wx, wy] = this.shut ? [0, 0] : wind;
      u0.set(u);
      v0.set(v);
      this.carry(u0, u, 0, 0.5, nx, ny - 1, dt);
      this.carry(v0, v, 0.5, 0, nx - 1, ny, dt);
      if (heat) {
        const heat0 = (this.heat0 ??= new Float32Array(heat.length));
        heat0.set(heat);
        this.carry(heat0, heat, 0.5, 0.5, nx - 1, ny - 1, dt);
        for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * sx + i; v[k] -= 0.5 * (heat[k] + heat[k - sx]) * LIFT * dt; }
      }
      if (open.left && wind[0] > 0) for (let j = 0; j < ny; j++) { u[j * sx] = wx; v[j * sx] = wy; }
      if (open.right && wind[0] < 0) for (let j = 0; j < ny; j++) { u[j * sx + nx] = wx; v[j * sx + nx - 1] = wy; }
      if (open.top && wind[1] > 0) for (let i = 0; i < nx; i++) { v[i] = wy; u[i] = wx; }
      if (open.bottom && wind[1] < 0) for (let i = 0; i < nx; i++) { v[ny * sx + i] = wy; u[(ny - 1) * sx + i] = wx; }
      this.churn(dt);
      this.push?.(dt);
      this.settle(rounds);
      // Shut in with nowhere to go (a valve closed on a steady wind), speeds would run away: start those afresh.
      let top = 0;
      for (let k = 0; k < u.length; k += 7) top += Math.abs(u[k]) + Math.abs(v[k]);
      if (!(top / (u.length / 7) < 3000)) this.reset();
      this.dt = dt;
      this.time += dt;
    }

    /** Pressure's push on a body, px⁴/s² (for a density of 1 per px²): [across, down]. */
    force(body) {
      const { nx, ny, sx, cx, cy, au, av, p, dt } = this;
      let fx = 0;
      let fy = 0;
      if (!dt) return [0, 0];
      const j2 = Math.min(ny - 1, Math.ceil(body.box[3] / cy) + 1);
      const i2 = Math.min(nx - 1, Math.ceil(body.box[2] / cx) + 1);
      for (let j = Math.max(1, Math.floor(body.box[1] / cy) - 1); j < j2; j++) for (let i = Math.max(1, Math.floor(body.box[0] / cx) - 1); i < i2; i++) {
        const k = j * sx + i;
        // Whatever part of a cell's walls isn't matched on its other side is the body's surface.
        fx += p[k] * (au[k] - au[k + 1]) * cy;
        fy += p[k] * (av[k] - av[k + sx]) * cx;
      }
      return [(fx * cx) / dt, (fy * cy) / dt];
    }
  }
  window.__EXA_FLOW__ = Flow;
})();
