// exa.figure: a person, drawn the same way in every lesson. Say where the hands and feet go; elbows and knees follow.
__EXA_KIT__((exa, { kinds, NS, f1, num, paint }) => {
  /** Where a two-part limb bends to reach from a to b. side picks which way. */
  function bend(a, b, upper, lower, side) {
    let [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const far = Math.hypot(dx, dy) || 0.001;
    const d = Math.min(upper + lower - 0.01, Math.max(Math.abs(upper - lower) + 0.01, far));
    [dx, dy] = [dx / far, dy / far];
    const end = [a[0] + dx * d, a[1] + dy * d];
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, upper * upper - along * along)) * side;
    return [[a[0] + dx * along - dy * off, a[1] + dy * along + dx * off], end];
  }
  const pair = (v) => (Array.isArray(v?.[0]) ? [v[0], v[1] ?? v[0]] : v ? [v, v] : undefined);
  const joints = new WeakMap();
  const limbs = new WeakMap();
  const beyond = new WeakMap();
  /** x,y is the ground between the feet. Everything else is worked out from the height. */
  function pose(p) {
    const s = num(p, "size", 120);
    const face = p.face < 0 ? -1 : 1;
    const [x, y] = [num(p, "x"), num(p, "y")];
    const [thigh, arm, back] = [s * 0.245, s * 0.19, s * 0.29];
    const swing = p.stride === undefined ? 0 : Math.sin(p.stride * 2 * Math.PI);
    const lift = p.stride === undefined ? 0 : Math.cos(p.stride * 2 * Math.PI);
    // Nothing said about which way they face or what they do: seen from the front, arms at their sides.
    const front = p.face === undefined && p.stride === undefined && !p.hip && !p.lean;
    const hip = p.hip ?? [x, y - thigh * 1.985 - (front ? 0.02 : 0.025) * s + Math.abs(swing) * s * 0.02];
    const lean = ((p.lean ?? 0) * Math.PI) / 180;
    const shoulder = [hip[0] + Math.sin(lean) * back * face, hip[1] - Math.cos(lean) * back];
    const nod = lean * 0.45;
    const head = [shoulder[0] + Math.sin(nod) * s * 0.145 * face, shoulder[1] - Math.cos(nod) * s * 0.145];
    const wide = p.stride !== undefined ? 0 : front ? 0.075 : 0.035;
    const feet = pair(p.feet) ?? [[x + (wide + swing * 0.16) * s * face, y - Math.max(0, lift) * s * 0.05], [x + (-wide - swing * 0.16) * s * face, y - Math.max(0, -lift) * s * 0.05]];
    // From the side a shoe shows: it rests on the point given, and a lifted heel (0 to 1) rocks it up on the toe.
    const heels = pair(p.heels === undefined || Array.isArray(p.heels) ? p.heels?.map((v) => [v]) : [p.heels]) ?? [[0], [0]];
    const soles = feet.map(([fx, fy], i) => {
      const a = exa.clamp(Number(heels[i][0]) || 0, 0, 1) * 1.05;
      const toe = [fx + s * 0.05 * face, fy - s * 0.025];
      return front ? [[fx, fy - s * 0.034]] : [[toe[0] - Math.cos(a) * s * 0.095 * face, toe[1] - Math.sin(a) * s * 0.095], toe];
    });
    const hang = (side) => [shoulder[0] + (front ? side * 0.12 : 0.02 + side * 0.07 - side * swing * 0.16) * s * face, shoulder[1] + s * (front ? 0.355 : 0.355)];
    const hands = pair(p.hands) ?? [hang(1), hang(-1)];
    return {
      s, hip, shoulder, head, front,
      feet, soles,
      legs: soles.map(([to], i) => [hip, ...bend(hip, to, thigh, thigh, front ? (i ? 1 : -1) * 0.3 : -face)]),
      arms: hands.map((to, i) => [shoulder, ...bend(shoulder, to, arm, arm, front ? (i ? 1 : -1) * (to[0] > shoulder[0] === !i ? -0.8 : 0.8) : face)]),
    };
  }
  const run = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${f1(x)} ${f1(y)}`).join("");
  kinds.figure = ["g", (el, p) => {
    const at = pose(p);
    joints.set(el, at);
    if (!el.firstChild) el.append(...["path", "path", "path", "path", "path", "path", "path", "path", "circle"].map((t) => document.createElementNS(NS, t)));
    if (!limbs.has(el)) limbs.set(el, [...el.children]);
    const [farArm, farLeg, farShoe, body, nearLeg, nearShoe, gap, nearArm, head] = limbs.get(el);
    // Astride a bike or a horse, the far arm and leg are on its other side: drawn before it.
    if (p.astride && !beyond.has(el)) {
      const it = p.astride.el;
      const g = document.createElementNS(NS, "g");
      g.append(farArm, farLeg, farShoe);
      if (it === el.parentNode) it.prepend(g);
      else if (it.parentNode === el.parentNode) it.before(g);
      else throw new Error("exa.figure astride: give the group the figure is in, or a part drawn beside it");
      beyond.set(el, g);
    }
    const near = paint(p.fill ?? p.tone ?? "muted");
    // The far arm and leg sit back a little, so crossing limbs can be told apart.
    const far = at.front ? near : `color-mix(in oklab, ${near} 62%, var(--exa-stock))`;
    const line = (e, pts, css, w) => { e.setAttribute("d", run(pts)); Object.assign(e.style, { fill: "none", stroke: css, strokeWidth: f1(w), strokeLinecap: "round", strokeLinejoin: "round" }); };
    const w = at.s * 0.068;
    line(farArm, at.arms[1], far, w * 0.86);
    line(farLeg, at.legs[1], far, w);
    line(body, [at.shoulder, at.hip], near, at.s * 0.105);
    line(nearLeg, at.legs[0], near, w);
    // A sliver of the page round the near arm, or it vanishes into the body behind it.
    line(gap, at.front ? [] : at.arms[0], "var(--exa-stock)", w * 0.86 + at.s * 0.014);
    line(nearArm, at.arms[0], near, w * 0.86);
    // The shoe starts where the leg really ended, so a foot out of reach stays on its leg.
    for (const [e, i, css] of [[nearShoe, 0, near], [farShoe, 1, far]]) {
      const [heel, toe] = at.soles[i];
      const end = at.legs[i][2];
      line(e, toe ? [end, [end[0] + toe[0] - heel[0], end[1] + toe[1] - heel[1]]] : [], css, at.s * 0.05);
    }
    for (const [k, v] of Object.entries({ cx: at.head[0], cy: at.head[1], r: at.s * 0.082 })) head.setAttribute(k, f1(v));
    head.style.fill = near;
  }];
  exa.figure = (p) => {
    const part = exa.part("figure", p);
    const far = beyond.get(part.el);
    if (far) {
      // What happens to the figure happens to the half of it drawn elsewhere.
      const { show, remove, set } = part;
      part.show = (on = true) => { far.style.display = on ? "" : "none"; return show.call(part, on); };
      part.remove = () => { far.remove(); remove.call(part); };
      part.set = (next) => { if (next.opacity !== undefined) far.style.opacity = next.opacity; return set.call(part, next); };
      if (p.opacity !== undefined) far.style.opacity = p.opacity;
    }
    // Where things are, to put a hat, a load or a label on.
    for (const k of ["head", "hip", "shoulder"]) Object.defineProperty(part, k, { get: () => joints.get(part.el)[k] });
    Object.defineProperty(part, "hands", { get: () => joints.get(part.el).arms.map((a) => a[2]) });
    Object.defineProperty(part, "feet", { get: () => joints.get(part.el).feet });
    return part;
  };

  /** One of Explore Anything's 6,000 line icons, for a thing that only has to be recognised. frame.ts sends the ones the code names. */
  const drawings = window.__EXA__.icons ?? {};
  kinds.icon = ["g", (el, p) => {
    const strokes = drawings[p.name];
    if (!strokes) throw new Error(drawings[p.name] === null ? `There's no icon "${p.name}". Find one with list_kits({icons:"${p.name.replace(/-/g, " ")}"})` : `Write the icon's name out in the call, exa.icon("${p.name}", …), so it can be loaded`);
    if (!el.firstChild) el.append(document.createElementNS(NS, "rect"), ...[strokes].flat().map(() => document.createElementNS(NS, "path")));
    const k = num(p, "size", 40) / 24;
    const [hit, ...paths] = el.children;
    for (const [a, v] of Object.entries({ x: 0, y: 0, width: 24, height: 24, fill: "transparent" })) hit.setAttribute(a, v);
    el.setAttribute("transform", `translate(${f1(num(p, "x"))} ${f1(num(p, "y"))}) rotate(${f1(num(p, "rotate"))}) scale(${(p.face < 0 ? -1 : 1) * k} ${k}) translate(-12 -12)`);
    [strokes].flat().forEach((d, i) => { paths[i].setAttribute("d", d); Object.assign(paths[i].style, { fill: p.fill ? paint(p.fill) : "none", stroke: paint(p.tone ?? "ink"), strokeWidth: (p.width ?? 2.5) / k, strokeLinecap: "round", strokeLinejoin: "round" }); });
  }];
  exa.icon = (name, p) => exa.part("icon", { ...p, name });
});
