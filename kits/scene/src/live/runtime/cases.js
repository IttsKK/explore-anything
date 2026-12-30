// exa.cases: call it, then see. A few real cases, one at a time: they say what will happen, the picture does it.
__EXA_KIT__((exa, { safely, row, over, say, post, tried, redraw, tells }) => {
  const dots = document.createElement("div");
  dots.className = "dots calls";
  dots.hidden = true;
  row.append(dots);
  let now;
  // Each question sets the picture up for itself, so sliders under it would say something else: they wait until it's over.
  // So do the buttons in the picture: pressed now, they'd show something other than what's asked.
  const hold = (on) => { over.inert = on; over.classList.toggle("held", on); post({ type: "calling", on }); };
  addEventListener("resize", () => { row.style.minHeight = ""; });
  exa.cases = (list, { reset, done } = {}) => {
    if (!Array.isArray(list) || !list.length) throw new Error("exa.cases takes a list: [{ask, options, answer, show, why}]");
    for (const [i, c] of list.entries()) {
      if (!c.ask || !Array.isArray(c.options) || c.options.length < 2 || c.options.length > 3) throw new Error(`Case ${i + 1} needs ask, and options: 2 or 3 short answers`);
      if (!c.options.includes(c.answer)) throw new Error(`Case ${i + 1}: answer has to be one of its options, word for word`);
      if (typeof c.show !== "function") throw new Error(`Case ${i + 1} needs show: () => …, the picture doing it once they've called it`);
      if (!c.why) throw new Error(`Case ${i + 1} needs why: one sentence, said once the picture has shown it`);
    }
    tells();
    now?.stop();
    const made = [];
    let at = 0, right = 0, turn = 0, open = false;
    // The row keeps its height while an answer plays with no buttons in it, so the picture stays put.
    const keep = () => { row.style.minHeight = `${row.offsetHeight}px`; };
    const clean = () => { for (const b of made.splice(0)) b.remove(); };
    const press = (label, fn, primary) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.className = "case" + (primary ? " primary" : "");
      b.addEventListener("click", safely(fn));
      row.insertBefore(b, dots);
      made.push(b);
    };
    const ask = () => {
      clean();
      open = true;
      run.quiet = false;
      const c = list[at];
      dots.children[at].className = "is";
      reset?.();
      c.begin?.();
      say.textContent = c.ask;
      run.quiet = true;
      for (const o of c.options) press(o, () => call(o));
    };
    const call = safely(async (o) => {
      if (!open) return;
      open = run.quiet = false;
      const c = list[at], mine = ++turn;
      const good = o === c.answer;
      if (good) right++;
      keep();
      clean();
      dots.children[at].className = good ? "yes" : "no";
      say.textContent = `You said ${/^[A-Z][a-z]/.test(o) ? o[0].toLowerCase() + o.slice(1) : o}…`;
      post({ type: "record", text: `"${c.ask}" Said "${o}": ${good ? "right" : `wrong, it's "${c.answer}"`}` });
      await c.show(good);
      if (mine !== turn) return;
      say.textContent = `${good ? "Right." : `It's “${c.answer.replace(/[.]$/, "")}”.`} ${c.why}`;
      run.quiet = true;
      run.late = undefined;
      if (at < list.length - 1) press("Next one", () => { at++; ask(); }, true);
      else {
        // The last one's reason stays up until they've read it; what done() says comes on a press.
        post({ type: "record", text: `Called ${right} of ${list.length} right` });
        row.classList.remove("calling");
        press("How did I do?", () => {
          clean();
          redraw();
          run.late = undefined;
          done?.({ right, of: list.length });
          run.quiet = false;
          hold(false);
          say.textContent = run.late || `${right} of ${list.length} right.`;
          press("Start again", () => run.start());
        }, true);
      }
    });
    const run = {
      start() {
        at = 0; right = 0; turn++;
        hold(true);
        row.classList.add("toured", "calling");
        dots.hidden = false;
        dots.replaceChildren(...list.map(() => document.createElement("i")));
        ask();
      },
      stop() { turn++; open = run.quiet = false; clean(); hold(false); row.style.minHeight = ""; row.classList.remove("calling"); dots.hidden = true; if (now === run) now = undefined; },
      get on() { return now === run; },
      get right() { return right; },
      /** For the check: every case, answered wrong and right in turn. */
      size: list.length, call, wrong: (i) => list[i].options.find((o) => o !== list[i].answer), answer: (i) => list[i].answer,
      next() { made.at(-1)?.click(); },
    };
    now = run;
    tried(run);
    run.start();
    return run;
  };
});
