// Runs inside the demo page (see playtest/resize.mjs): measures the lesson window's layout
// and returns what a person would see as broken, at whatever size the window is now.
// - the visual, the step and its buttons overlapping each other, or leaving the window
// - a button cut off by the window's edge
// - a component wider than the visual (cut off at its side)
// - a component that doesn't fill its frame (it kept an old size after a resize)
// - the visual's components running past its bottom, so the controls under it cut off the last one
// - a slider track squeezed too short to drag (beside a long label and a play button, narrow)
// - the step's words running wider than their panel
// - once a task is answered (`answered`, see checkAnswered in resize.mjs), with the step beside the
//   visual: the step's title or its feedback out of view, so the panel scrolls (the answers not chosen
//   glide shut to make room: TaskView). Stacked narrow, the step scrolls by design: not checked.
// `settled`: false mid-resize (only what's wrong at every moment is checked), true once still.
(settled, answered = false) => {
  const issues = [];
  const box = (el) => el && el.getBoundingClientRect();
  const visible = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && r.width > 0 && r.height > 0;
  };
  const px = (n) => Math.round(n);
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const win = box(document.querySelector(".workspace"));
  if (!win) return ["no lesson window"];
  const size = `${px(win.width)}×${px(win.height)}`;
  const inside = (r, name) => {
    if (r.left < win.left - 1 || r.right > win.right + 1 || r.top < win.top - 1 || r.bottom > win.bottom + 1) issues.push(`${size}: ${name} leaves the window`);
  };

  const stage = document.querySelector(".lesson .stage, .figures .stage");
  const head = document.querySelector(".steps .head");
  const foot = document.querySelector(".steps .foot");
  const regions = [
    ["the visual", visible(stage) && box(stage)],
    ["the step", visible(head) && box(head)],
    ["the buttons", visible(foot) && box(foot)],
    ["the caption", visible(document.querySelector(".figures .caption")) && box(document.querySelector(".figures .caption"))],
  ].filter(([, r]) => r);
  for (const [name, r] of regions) inside(r, name);
  for (let i = 0; i < regions.length; i++)
    for (let j = i + 1; j < regions.length; j++) if (overlap(regions[i][1], regions[j][1])) issues.push(`${size}: ${regions[i][0]} overlaps ${regions[j][0]}`);
  for (const b of document.querySelectorAll(".steps .foot button")) if (visible(b)) inside(box(b), `the "${b.textContent.trim()}" button`);
  if (head && head.scrollWidth > head.clientWidth + 1) issues.push(`${size}: the step's words run wider than their panel`);
  const title = head?.querySelector(".step h2");
  const slot = head?.querySelector("[data-slot]");
  if (answered && head?.querySelector(".task.done") && title && slot && visible(stage) && box(stage).right <= box(head).left) {
    const h = box(head);
    const past = Math.max(h.top - box(title).top, box(slot).bottom - h.bottom);
    if (past > 1) issues.push(`${size}: once answered, the step runs ${px(head.scrollHeight - head.clientHeight)}px past its panel, so its ${h.top - box(title).top > 1 ? "title scrolls away" : "feedback is cut off"}`);
  }

  // A slider squeezed beside its label (and play button) until there's hardly anything left to drag.
  if (settled)
    for (const track of document.querySelectorAll(".stage .controls .track[role=slider]"))
      if (visible(track) && box(track).width < 96) issues.push(`${size}: the "${track.getAttribute("aria-label")}" slider is squeezed to ${px(box(track).width)}px, too short to drag`);

  const visual = document.querySelector(".stage .visual");
  if (visual && visible(stage)) {
    const v = box(visual);
    const past = visual.scrollHeight - visual.clientHeight;
    if (settled && past > 1) issues.push(`${size}: the visual runs ${px(past)}px past its panel, so the controls cut off its bottom`);
    for (const frame of document.querySelectorAll(".visual .frame")) {
      const f = box(frame);
      const kind = frame.getAttribute("aria-label");
      if (f.left < v.left - 1 || f.right > v.right + 1) issues.push(`${size}: ${kind} is wider than the visual`);
      if (!settled) continue;
      const content = frame.querySelector(".content");
      const root = content?.firstElementChild;
      if (!root || !visible(root)) continue;
      const c = box(content);
      const r = box(root);
      if (r.width < c.width - 4 || r.width > c.width + 4) issues.push(`${size}: ${kind} is ${px(r.width)}px wide in a ${px(c.width)}px frame (did it keep an old size?)`);
    }
  }
  return issues;
};
