// exa.plot: axes, curves, traces and dots that look like Explore Anything's graphs, inside a live scene.
__EXA_KIT__((exa) => {
  const nice = (span, count) => {
    const raw = span / count;
    const base = 10 ** Math.floor(Math.log10(raw));
    return base * [1, 2, 2.5, 5, 10].find((m) => base * m >= raw - 1e-12);
  };
  /** As many decimals as it takes to write the step in full: 2.5 needs one. */
  const digitsOf = (step) => { for (let d = 0; d < 4; d++) if (Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) < 1e-6) return d; return 4; };
  let made = 0;

  exa.plot = ({ x = 46, y = 20, w = 430, h = 330, xRange = [0, 10], yRange = [0, 10], xLabel = "", yLabel = "", xFormat, yFormat, grid = true } = {}) => {
    for (const [name, r] of [["xRange", xRange], ["yRange", yRange]]) if (!Array.isArray(r) || !(r[1] > r[0])) throw new Error(`exa.plot ${name} should be [low, high]`);
    let [x0, x1] = xRange;
    let [y0, y1] = yRange;
    const X = (v) => x + ((v - x0) / (x1 - x0)) * w;
    const Y = (v) => y + h - ((v - y0) / (y1 - y0)) * h;
    const root = exa.group({});
    const axes = exa.group({ in: root });
    const inside = exa.group({ in: root });
    const over = exa.group({ in: root });
    const NS = "http://www.w3.org/2000/svg";
    const clip = document.createElementNS(NS, "clipPath");
    clip.id = "plot" + ++made;
    const area = document.createElementNS(NS, "rect");
    for (const [k, v] of Object.entries({ x, y: y - 3, width: w + 3, height: h + 5 })) area.setAttribute(k, v);
    clip.append(area);
    root.el.prepend(clip);
    inside.el.setAttribute("clip-path", `url(#${clip.id})`);

    const redraws = [];
    const labels = [];
    const guides = [];
    function axis() {
      axes.el.replaceChildren();
      const sx = nice(x1 - x0, Math.max(2, Math.min(8, w / 62)));
      const sy = nice(y1 - y0, Math.max(2, Math.min(7, h / 42)));
      const fx = xFormat ?? ((n) => exa.format(n, digitsOf(sx)));
      const fy = yFormat ?? ((n) => exa.format(n, digitsOf(sy)));
      for (let v = Math.ceil(x0 / sx - 1e-9) * sx; v <= x1 + sx * 1e-6; v += sx) {
        if (grid) exa.line({ in: axes, x1: X(v), y1: y, x2: X(v), y2: y + h, stroke: "grid", width: 1 });
        exa.text(fx(Math.abs(v) < sx * 1e-6 ? 0 : v), { in: axes, x: X(v), y: y + h + 13, size: 11, tone: "muted", align: "center" });
      }
      for (let v = Math.ceil(y0 / sy - 1e-9) * sy; v <= y1 + sy * 1e-6; v += sy) {
        if (grid) exa.line({ in: axes, x1: x, y1: Y(v), x2: x + w, y2: Y(v), stroke: "grid", width: 1 });
        // The corner's 0 is on the x axis already.
        if (Math.abs(v - y0) > sy * 1e-6 || y0 !== 0 || x0 !== 0) exa.text(fy(Math.abs(v) < sy * 1e-6 ? 0 : v), { in: axes, x: x - 7, y: Y(v), size: 11, tone: "muted", align: "right" });
      }
      exa.line({ in: axes, x1: x, y1: y + h, x2: x + w, y2: y + h, stroke: "axis", width: 1.25 });
      exa.line({ in: axes, x1: x, y1: y, x2: x, y2: y + h, stroke: "axis", width: 1.25 });
      if (xLabel) exa.text(xLabel, { in: axes, x: x + w, y: y + h + 29, size: 12, tone: "muted", align: "right" });
      if (yLabel) exa.text(yLabel, { in: axes, x: x - 34 < 0 ? 4 : x - 34, y: y - 12, size: 12, tone: "muted", align: "left" });
    }

    /** A spot beside the line for its name, clear of the other names. */
    function name(part, text, pts) {
      const wide = text.length * 6.8 + 6;
      const seen = pts.filter(([, py]) => py >= y - 1 && py <= y + h + 1);
      const others = labels.filter((l) => l.part !== part && l.box);
      const clash = (b) => b[0] < x + 2 || b[2] > x + w + 2 || b[1] < y - 4 || b[3] > y + h - 2 || others.some(({ box: o }) => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3]);
      const across = (b) => labels.filter((l) => l.part !== part).reduce((n, l) => n + (l.pts ?? []).filter(([px, py]) => px > b[0] && px < b[2] && py > b[1] && py < b[3]).length, 0) + seen.filter(([px, py]) => px > b[0] && px < b[2] && py > b[1] && py < b[3]).length;
      let best;
      for (const at of [0.92, 0.8, 0.68, 0.55, 0.4, 0.25, 0.1]) for (const side of [-1, 1]) {
        const p = seen[Math.min(seen.length - 1, Math.floor(at * seen.length))];
        if (!p) continue;
        const [cx, cy] = [Math.min(x + w - wide / 2, Math.max(x + wide / 2 + 4, p[0])), p[1] + side * 14];
        const box = [cx - wide / 2, cy - 8, cx + wide / 2, cy + 8];
        const score = (clash(box) ? 1000 : 0) + across(box) + (1 - at) * 3;
        if (!best || score < best.score) best = { score, cx, cy, box };
      }
      const mine = labels.find((l) => l.part === part) ?? (labels.push({ part }), labels.at(-1));
      mine.pts = seen;
      mine.box = best?.box;
      part.show(!!best);
      if (best) part.set({ x: best.cx, y: best.cy });
    }

    const plot = {
      X, Y, x, y, w, h,
      /** A function of x, or a list of [x, y]. set(next) redraws it. */
      curve(src, { tone = "ink", label, dash = false, width = 2.75 } = {}) {
        const line = exa.path({ in: inside, points: [], tone, dash, width: dash ? 1.75 : width });
        const tag = label ? exa.text(label, { in: over, x: 0, y: 0, tone: tone === "ink" ? "text" : tone, bold: true, align: "center" }) : undefined;
        const draw = () => {
          const pts = [];
          if (typeof src === "function") {
            for (let i = 0; i <= 160; i++) {
              const at = x0 + ((x1 - x0) * i) / 160;
              const v = src(at);
              if (Number.isFinite(v)) pts.push([X(at), Math.max(y - 2 * h, Math.min(y + 3 * h, Y(v)))]);
            }
          } else for (const [a, b] of src) if (Number.isFinite(a) && Number.isFinite(b)) pts.push([X(a), Y(b)]);
          line.set({ points: pts });
          if (tag) name(tag, tag.props.text, pts);
          else if (!labels.some((l) => l.part === line)) labels.push({ part: line, pts });
          else labels.find((l) => l.part === line).pts = pts;
          guides.forEach((g) => g());
        };
        redraws.push(draw);
        draw();
        return { set(next) { src = next ?? src; draw(); return this; }, show(on) { line.show(on); tag?.show(on); return this; } };
      },
      /** A line that grows: add(x, y) as things happen. */
      trace({ tone = "accent", max = 600, width = 2.5 } = {}) {
        const pts = [];
        const line = exa.path({ in: inside, points: [], tone, width });
        const draw = () => line.set({ points: pts.map(([a, b]) => [X(a), Y(b)]) });
        redraws.push(draw);
        return {
          add(a, b) { if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("trace.add needs two finite numbers"); pts.push([a, b]); if (pts.length > max) pts.shift(); draw(); return this; },
          clear() { pts.length = 0; draw(); return this; },
        };
      },
      dot({ x: a = 0, y: b = 0, tone = "accent", label, r = 6 } = {}) {
        const mark = exa.circle({ in: over, x: X(a), y: Y(b), r, fill: tone, stroke: "surface", width: 2 });
        const tag = label ? exa.text(label, { in: over, x: 0, y: 0, bold: true, tone: "text", align: "center" }) : undefined;
        const at = { x: a, y: b };
        const draw = () => {
          mark.set({ x: X(at.x), y: Y(at.y) });
          const wide = String(tag?.props.text ?? "").length * 3.4 + 6;
          tag?.set({ x: Math.min(x + w - wide, Math.max(x + wide, X(at.x))), y: Y(at.y) < y + 26 ? Y(at.y) + 17 : Y(at.y) - 16 });
        };
        redraws.push(draw);
        draw();
        return { part: mark, set(next) { Object.assign(at, next); if (next.label !== undefined) tag?.set({ text: next.label }); draw(); return this; }, show(on) { mark.show(on); tag?.show(on); return this; } };
      },
      /** A dashed line at one x or one y. */
      guide({ x: gx, y: gy, label, tone = "muted" } = {}) {
        const line = exa.line({ in: inside, x1: 0, y1: 0, x2: 0, y2: 0, stroke: tone, width: 1.5, dash: true });
        const tag = label ? exa.text(label, { in: over, x: 0, y: 0, tone, size: 12 }) : undefined;
        const at = { x: gx, y: gy };
        const draw = () => {
          const wide = String(tag?.props.text ?? "").length * 6.2 + 4;
          if (at.x !== undefined) {
            line.set({ x1: X(at.x), x2: X(at.x), y1: y, y2: y + h });
            const right = X(at.x) + wide + 6 < x + w;
            tag?.set({ x: X(at.x) + (right ? 6 : -6), y: y + 9, align: right ? "left" : "right" });
          } else {
            line.set({ y1: Y(at.y), y2: Y(at.y), x1: x, x2: x + w });
            // Whichever end, above or below, has least running through it.
            let best;
            for (const align of ["right", "left"]) for (const side of [-10, 11]) {
              const lx = align === "right" ? x + w - 4 - wide : x + 5;
              const ly = Y(at.y) + side;
              const crossed = labels.reduce((n, l) => n + (l.pts ?? []).filter(([px, py]) => px > lx - 3 && px < lx + wide + 3 && Math.abs(py - ly) < 11).length + (l.box && l.box[0] < lx + wide && lx < l.box[2] && Math.abs((l.box[1] + l.box[3]) / 2 - ly) < 15 ? 40 : 0), 0) + (ly < y || ly > y + h - 6 ? 80 : 0);
              if (!best || crossed < best.crossed) best = { crossed, lx, ly, align };
            }
            tag?.set({ x: best.align === "right" ? best.lx + wide : best.lx, y: best.ly, align: best.align });
          }
        };
        guides.push(draw);
        draw();
        return { set(next) { Object.assign(at, next); if (next.label !== undefined) tag?.set({ text: next.label }); draw(); return this; }, show(on) { line.show(on); tag?.show(on); return this; } };
      },
      /** Zooms to new ranges; everything on it follows. */
      range(nextX = [x0, x1], nextY = [y0, y1]) { [x0, x1] = nextX; [y0, y1] = nextY; axis(); redraws.forEach((f) => f()); guides.forEach((f) => f()); return plot; },
      show(on) { root.show(on); return plot; },
    };
    axis();
    return plot;
  };
});
