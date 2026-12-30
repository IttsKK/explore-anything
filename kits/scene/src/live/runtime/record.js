// exa.table and exa.sum: what the learner has tried, kept side by side, and the arithmetic behind a number.
__EXA_KIT__((exa, { kinds, NS, paint }) => {
  /** Words with live terms picked out: "3 × {17} = {ok:51}". */
  const TERM = /\{(?:([a-zA-Z0-9]+):)?([^{}]+)\}/g;
  kinds.sum = ["text", (el, p) => {
    const size = p.size ?? 16;
    // Kept whole: one that has grown past the picture's side is moved in.
    const keep = () => {
      if (el.dataset.off) el.style.translate = el.dataset.off = "";
      const b = el.getBBox(), by = b.width > exa.W - 12 ? 6 - b.x : Math.max(0, 6 - b.x) || Math.min(0, exa.W - 6 - b.x - b.width);
      if (b.width && by) el.style.translate = el.dataset.off = `${by}px 0`;
    };
    if (el.dataset.sum === undefined) el.append(document.createElementNS(NS, "tspan"));
    kinds.text[1](el, { ...p, size, text: el.textContent });
    const said = String(p.text ?? "");
    if (el.dataset.sum === said) return;
    el.dataset.sum = said;
    const spans = [];
    let at = 0;
    const put = (text, tone) => {
      if (!text) return;
      const s = document.createElementNS(NS, "tspan");
      s.textContent = text;
      if (tone) { s.style.fill = tone; s.style.fontWeight = 750; }
      spans.push(s);
    };
    for (const m of said.matchAll(TERM)) {
      put(said.slice(at, m.index));
      put(m[2], paint(m[1] ?? "accent"));
      at = m.index + m[0].length;
    }
    put(said.slice(at));
    el.replaceChildren(...spans);
    keep();
  }];
  /** The working behind a number, live: exa.sum("{4} + {5} = {ok:9}", {x, y}). set with the next words. */
  exa.sum = (text, p) => {
    const part = exa.part("sum", { align: p?.x < 100 ? "left" : "center", x: exa.W / 2, ...p, text });
    const plain = part.set.bind(part);
    part.set = (next) => plain(typeof next === "string" ? { text: next } : next);
    return part;
  };

  const ROW = 24;
  /**
   * What they've tried so far, a row each: exa.table({x, y, w, columns}).add(["60 km/h", "18 m"]).
   * The newest stay; numbers line up on the right.
   */
  exa.table = ({ x = 20, y = 20, w = 220, columns = [], rows = [], most = 6 } = {}) => {
    if (!columns.length) throw new Error("exa.table needs columns: the name over each one");
    const root = exa.group({});
    const body = exa.group({ in: root });
    let kept = [];
    const n = columns.length;
    // The first column names the row and gets what the others leave.
    const each = n > 1 ? Math.min(w / n, Math.max(96, w / (n + 0.4))) : 0;
    const right = (i) => x + w - 8 - (n - 1 - i) * each;
    const cell = (into, i, text, y, p) => exa.text(String(text), { in: into, x: i ? right(i) : x + 8, y, align: i ? "right" : "left", size: 13, ...p });
    const head = exa.group({ in: root });
    columns.forEach((c, i) => cell(head, i, c, y + ROW / 2 - 2, { size: 12, tone: "muted" }));
    exa.line({ in: head, x1: x, y1: y + ROW, x2: x + w, y2: y + ROW, stroke: "axis", width: 1.25 });
    function draw(fresh) {
      body.el.replaceChildren();
      root.show(kept.length > 0);
      kept.forEach(({ cells, tone }, r) => {
        const top = y + ROW * (r + 1);
        if (r === kept.length - 1 && fresh) {
          const flash = exa.rect({ in: body, x, y: top + 1, w, h: ROW - 1, r: 5, fill: "accentSoft" });
          void exa.tween(1.2, (k) => flash.set({ opacity: 1 - k }));
        }
        cells.forEach((c, i) => cell(body, i, c, top + ROW / 2 + 0.5, { ...(tone ? { tone } : {}), bold: i > 0 }));
        if (r < kept.length - 1) exa.line({ in: body, x1: x, y1: top + ROW, x2: x + w, y2: top + ROW, stroke: "grid", width: 1 });
      });
    }
    const fit = (cells) => {
      if (!Array.isArray(cells) || cells.length !== n) throw new Error(`A row of this exa.table is a list of ${n}: ${columns.join(", ")}`);
      return cells;
    };
    const handle = {
      add(cells, { tone } = {}) { kept = [...kept, { cells: fit(cells), tone }].slice(-most); draw(true); return handle; },
      set(next) { kept = next.map((cells) => ({ cells: fit(cells) })).slice(-most); draw(false); return handle; },
      clear() { kept = []; draw(false); return handle; },
      show(on = true) { root.el.style.visibility = on ? "" : "hidden"; return handle; },
      get count() { return kept.length; },
    };
    handle.set(rows);
    return handle;
  };
});
