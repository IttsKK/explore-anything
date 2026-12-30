// exa.walk: the answer, played a beat at a time, with one set of controls in every lesson: play, back, on, and "try it".
// Each beat says one thing while one thing happens. Then the picture is the learner's.
__EXA_KIT__((exa, { checking, safely, row, say, tour, svg, post, fixes, fit, fields, values, changed, tells }) => {
  const ICON = {
    back: "M10.5 3.5 6 8l4.5 4.5", next: "M5.5 3.5 10 8l-4.5 4.5", play: "M5 3.2v9.6L12.6 8z", pause: "M5.2 3.5v9M10.8 3.5v9",
    again: "M13 8a5 5 0 1 1-1.6-3.7M13 2.6v2.6h-2.6",
  };
  const bar = document.createElement("div");
  bar.className = "walk";
  bar.hidden = true;
  const make = (name, word, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "step " + name;
    const draw = (icon, label, text = "") => { b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICON[icon]}" fill="${icon === "play" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; if (text) b.append(text); b.setAttribute("aria-label", label); b.title = label; };
    if (ICON[name]) draw(name, word);
    b.addEventListener("click", safely(fn));
    return { b, draw };
  };
  let now;
  const back = make("back", "Back", () => now?.go(now.at - (now.t > 0.6 * now.beats[now.at].seconds || !now.at ? 0 : 1)));
  const play = make("play", "Play", () => now?.toggle());
  const next = make("next", "Next", () => now?.next());
  const dots = document.createElement("div");
  dots.className = "dots";
  const skip = make("skip", "Skip", () => now?.finish());
  bar.append(back.b, play.b, next.b, dots, skip.b);
  const again = make("again", "Watch again", () => now?.replay());
  again.draw("again", "Watch it again", "Watch again");
  again.b.hidden = true;
  row.append(bar, again.b);
  // The words keep their own line afterwards too, so nothing jumps when the walk ends.
  const dress = () => row.classList.add("toured");

  /** About how long the words take to read. */
  const reading = (text) => Math.max(1.6, String(text).split(/\s+/).length / 2.9);

  exa.walk = (beats, { reset, done, tryIt = "Try it" } = {}) => {
    if (!Array.isArray(beats) || !beats.length) throw new Error("exa.walk takes a list of beats: [{say, seconds, draw: k => …}]");
    for (const [i, b] of beats.entries()) {
      if (typeof b.say !== "string" || !b.say.trim()) throw new Error(`Beat ${i + 1} needs say: one short sentence`);
      if (![b.draw, b.run, b.begin].some((f) => typeof f === "function")) throw new Error(`Beat ${i + 1} needs draw: k => … (or run: dt => …), so something happens while it's said`);
    }
    if (typeof reset !== "function") throw new Error("exa.walk needs reset: () => put everything back as it was before the first beat. Going back plays from there");
    const long = beats.findIndex((b) => b.say.split(/\s+/).length > 24);
    if (long >= 0) fixes.add(`Beat ${long + 1} says ${beats[long].say.split(/\s+/).length} words at once: one short sentence for each thing that happens`);
    tells();
    now?.end();
    dress();
    const list = beats.map((b) => ({ ...b, seconds: Math.max(0.2, b.seconds ?? 1.5) }));
    const begun = { ...values };
    const w = {
      beats: list, at: 0, t: 0, held: 0, playing: false, on: false, told: false,
      words() {
        say.textContent = list[w.at].say;
        [...dots.children].forEach((d, i) => { d.className = i < w.at ? "was" : i === w.at ? "is" : ""; });
        back.b.disabled = !w.at && !w.t;
        const last = w.at === list.length - 1;
        next.b.disabled = false;
        skip.b.textContent = tryIt;
        skip.b.classList.toggle("primary", last && w.t >= list[w.at].seconds);
      },
      state() { play.draw(w.playing ? "pause" : "play", w.playing ? "Pause" : "Play"); },
      move(dt) {
        const b = list[w.at];
        const was = w.t;
        w.t = Math.min(b.seconds, w.t + dt);
        if (w.t > was) { b.run?.(w.t - was); const k = w.t / b.seconds; b.draw?.(k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2); }
      },
      /** Puts the picture where this beat begins: from the start, through all that came before. */
      go(i, over = false) {
        i = exa.clamp(i, 0, list.length - 1);
        if (!over) w.tell(true);
        reset();
        for (let j = 0; j < i; j++) { w.at = j; w.t = 0; list[j].begin?.(); if (list[j].run) for (let t = 0; t < list[j].seconds; t += 1 / 60) list[j].run(1 / 60); list[j].draw?.(1); }
        w.at = i; w.t = 0; w.held = 0;
        list[i].begin?.();
        list[i].draw?.(0);
        w.words();
      },
      next() { const b = list[w.at]; if (w.t < b.seconds) { while (w.t < b.seconds) w.move(1 / 60); w.held = 0; } if (w.at < list.length - 1) { w.at++; w.t = 0; w.held = 0; list[w.at].begin?.(); list[w.at].draw?.(0); w.words(); w.playing = true; w.state(); } else w.finish(); },
      /** To the end of this beat. */
      over() { while (w.t < list[w.at].seconds) w.move(1 / 60); },
      /** Asked for again: it was told about the settings it opened with, so the sliders they moved go back there. */
      replay() { for (const n of changed) if (n in begun && values[n] !== begun[n]) exa.set(n, begun[n]); changed.clear(); w.start(); },
      toggle() { if (!w.playing && w.at === list.length - 1 && w.t >= list[w.at].seconds) { w.start(); return; } w.playing = !w.playing; w.state(); },
      start() {
        w.on = true; w.playing = true;
        row.classList.add("walking"); svg.classList.add("walking");
        bar.hidden = false; again.b.hidden = true;
        dots.replaceChildren(...list.map(() => document.createElement("i")));
        w.go(0); w.state();
      },
      /** Over to the learner, from where the last beat leaves it. */
      finish() {
        if (!w.on) return;
        w.go(list.length - 1, true);
        while (w.t < list[w.at].seconds) w.move(1 / 60);
        w.close();
        for (const f of fields) f.first();
        say.textContent = "";
        done?.();
        post({ type: "record", text: "Watched the walkthrough" });
      },
      /** The lesson went on to another step, or came back to this one. */
      leave() { if (w.on) w.finish(); again.b.hidden = true; w.left = true; },
      back() { if (w.left && !w.on) again.b.hidden = false; w.left = false; },
      /** The lesson's sliders and numbers wait until the picture is of them, not of the last beat. */
      tell(on) { if (on !== w.told) post({ type: "touring", on: (w.told = on) }); },
      close() { w.tell(false); w.on = false; w.playing = false; row.classList.remove("walking"); svg.classList.remove("walking"); bar.hidden = true; again.b.hidden = false; fit(); },
      end() { w.stop(); w.close(); again.b.hidden = true; },
    };
    w.stop = exa.loop((dt) => {
      if (!w.on || !w.playing) return;
      const b = list[w.at];
      if (w.t < b.seconds) { w.move(dt); if (w.t >= b.seconds) w.words(); }
      w.held += dt;
      if (w.t < b.seconds || w.held < Math.max(reading(b.say), b.seconds + 0.9)) return;
      if (w.at < list.length - 1) w.next(); else { w.playing = false; w.state(); w.words(); }
    });
    now = w;
    tour(w);
    w.start();
    return { restart: () => w.start(), stop: () => w.end(), get on() { return w.on; } };
  };
  // It has played: reaching into the picture takes it over, "Try it" or not.
  svg.addEventListener("pointerdown", () => { if (now?.on && !now.playing && now.at === now.beats.length - 1 && now.t >= now.beats[now.at].seconds) now.finish(); });
  void checking;
});
