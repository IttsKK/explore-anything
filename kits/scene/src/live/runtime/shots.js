// What the learner will see, as one picture for the agent that wrote it: it can't look at the window itself.
__EXA_KIT__((exa, { checking, shots, svg, layers }) => {
  if (!checking) return;
  const taken = [];
  const load = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(undefined); i.src = src; });
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--exa-${name}`).trim() || "#888";
  shots.take = (when, words, buttons) => {
    if (taken.length >= 9) return;
    const copy = svg.cloneNode(true);
    copy.setAttribute("width", exa.W); copy.setAttribute("height", exa.H);
    copy.style.cssText = document.documentElement.style.cssText;
    copy.style.setProperty("--small", "1");
    copy.style.fontFamily = "Figtree, system-ui, sans-serif";
    const rule = document.createElementNS("http://www.w3.org/2000/svg", "style");
    rule.textContent = "text{paint-order:stroke;stroke-width:3px;stroke-linejoin:round}";
    copy.prepend(rule);
    const under = layers.flatMap((l) => { const c = l.shot?.(); if (!c) return []; const still = document.createElement("canvas"); still.width = c.canvas.width; still.height = c.canvas.height; if (still.width && still.height) still.getContext("2d").drawImage(c.canvas, 0, 0); return still.width ? [{ still, ...c.at }] : []; });
    const over = [...document.querySelectorAll("#over button:not([hidden])")].concat([...document.querySelectorAll("#over .own:not([hidden])")]).map((b) => ({ text: b.className === "own" ? `${b.textContent}: ${b.querySelector("input").value.slice(0, 24)}` : b.textContent, x: Number(b.dataset.x), y: Number(b.dataset.y) }));
    const drawn = new XMLSerializer().serializeToString(copy);
    // The same picture again tells its author nothing.
    if (!under.length && taken.some((t) => t.svg === drawn && t.words === words.trim())) return;
    taken.push({ when, words: words.trim(), buttons, under, over, svg: drawn });
  };
  shots.sheet = async () => {
    if (!taken.length) return undefined;
    // The start and the last always; the rest spread over what's between.
    const most = 6;
    const pick = taken.length <= most ? taken : [...new Set(Array.from({ length: most }, (_, i) => Math.round((i * (taken.length - 1)) / (most - 1))))].map((i) => taken[i]);
    const w = exa.W > 500 ? 600 : 460;
    const k = w / exa.W;
    const [h, head, foot, gap] = [exa.H * k, 24, 44, 12];
    const cols = pick.length > 1 ? 2 : 1;
    const page = document.createElement("canvas");
    page.width = cols * (w + gap) + gap;
    page.height = Math.ceil(pick.length / cols) * (head + h + foot + gap) + gap;
    const g = page.getContext("2d");
    g.fillStyle = css("surface"); g.fillRect(0, 0, page.width, page.height);
    g.textBaseline = "middle";
    const clip = (s, wide) => { let t = s; while (t && g.measureText(t).width > wide) t = t.slice(0, -2); return t === s ? s : t + "…"; };
    for (const [i, t] of pick.entries()) {
      const [x, y] = [gap + (i % cols) * (w + gap), gap + Math.floor(i / cols) * (head + h + foot + gap)];
      g.font = "600 13px system-ui, sans-serif"; g.fillStyle = css("muted");
      g.fillText(clip(`${i + 1}. ${t.when}`, w), x, y + head / 2);
      g.fillStyle = css("stock"); g.fillRect(x, y + head, w, h);
      for (const u of t.under) g.drawImage(u.still, x + u.x * k, y + head + u.y * k, u.w * k, u.h * k);
      const image = await load("data:image/svg+xml;charset=utf-8," + encodeURIComponent(t.svg));
      if (image) g.drawImage(image, x, y + head, w, h);
      g.font = "600 13px system-ui, sans-serif";
      const pill = (text, px, py) => { const wide = g.measureText(text).width + 20; g.fillStyle = css("accent"); g.beginPath(); g.roundRect(px, py - 12, wide, 24, 7); g.fill(); g.fillStyle = css("on-accent"); g.fillText(text, px + 10, py); return wide; };
      for (const b of t.over) { const wide = g.measureText(b.text).width + 20; pill(b.text, x + b.x * k - wide / 2, y + head + b.y * k); }
      let bx = x;
      for (const b of t.buttons.slice(0, 4)) bx += pill(b, bx, y + head + h + 14) + 6;
      g.font = "500 13px system-ui, sans-serif"; g.fillStyle = css("text");
      if (t.words) g.fillText(clip(t.words, w), x, y + head + h + (t.buttons.length ? 34 : 14));
    }
    const url = page.toDataURL("image/jpeg", 0.82);
    return url.startsWith("data:image/jpeg") ? url : undefined;
  };
});
