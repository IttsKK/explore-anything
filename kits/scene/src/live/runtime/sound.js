// exa.sound: notes, tones and clicks a learner sets off, inside a live scene. Pictures of sound that can be heard.
// Browsers keep a page silent until it's pressed: begin() starts as soon as it may, and offers "Turn on sound" until then.
__EXA_KIT__((exa, { checking, safely, row, fixes, touched }) => {
  const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  /** "A4" → 440, "F#3", "Bb2", or a frequency as it is. */
  function hz(note) {
    if (typeof note === "number" && Number.isFinite(note) && note > 0) return note;
    const m = /^([A-G])([#b♯♭]?)(-?\d)$/.exec(String(note));
    if (!m) throw new Error(`"${note}" isn't a note. Write one like "C4" or "F#3", or a frequency in Hz`);
    const semis = NOTES[m[1]] + (/[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0) + (Number(m[3]) - 4) * 12 - 9;
    return 440 * 2 ** (semis / 12);
  }
  /** Overtone strengths: how each kind of sound is built. */
  const WAVES = { sine: [1], soft: [1, 0.35, 0.12, 0.05], piano: [1, 0.5, 0.28, 0.16, 0.08, 0.05], organ: [1, 0.8, 0, 0.5, 0, 0, 0, 0.3], reed: [1, 0.7, 0.55, 0.45, 0.35, 0.25, 0.2, 0.15], voice: Array.from({ length: 30 }, (_, i) => 1 / (i + 1) ** 0.9) };

  let ctx;
  let master;
  let muted = false;
  const waves = new Map();
  const held = new Set();
  /** A mouth: which overtones each vowel lets through (Hz, strength), roughly a tenor's. */
  const VOWELS = { a: [[650, 1], [1080, 0.5], [2650, 0.3]], e: [[400, 1], [1700, 0.4], [2600, 0.3]], i: [[290, 1], [1870, 0.35], [2800, 0.3]], o: [[400, 1], [800, 0.45], [2600, 0.15]], u: [[350, 1], [600, 0.3], [2700, 0.08]] };
  const vowel = (v) => { if (!(v in VOWELS)) throw new Error(`"${v}" isn't a vowel here. Use ${Object.keys(VOWELS).join(", ")}`); return VOWELS[v]; };
  let toggle;
  let waiting = [];
  function wake() {
    if (!waiting.length || checking || document.hidden || !audio()) return;
    // Where it isn't allowed yet the sound stays suspended, however it was asked.
    setTimeout(() => { if (ctx.state !== "running") return; const now = waiting; waiting = []; relabel(); for (const f of now) f(); }, 60);
  }
  for (const e of ["pointerup", "keyup"]) addEventListener(e, () => wake());
  addEventListener("message", (e) => { if (e.source === parent && e.data?.learner) wake(); });
  document.addEventListener("visibilitychange", wake);
  let relabel = () => {};
  function speaker() {
    if (toggle) return;
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "sound";
    const draw = () => {
      toggle.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
      toggle.setAttribute("aria-pressed", String(!muted));
      toggle.classList.toggle("off", waiting.length > 0);
      toggle.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'}</svg>`;
    };
    relabel = () => { draw(); if (waiting.length) { toggle.append("Turn on sound"); toggle.setAttribute("aria-label", "Turn on sound"); } };
    toggle.addEventListener("click", () => { if (waiting.length) return; muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02); draw(); });
    relabel();
    row.append(toggle);
  }
  /** Ready to play, or undefined until the learner has pressed something. */
  function audio() {
    if (checking) return undefined;
    if (!ctx) {
      if (!waiting.length && !touched() && navigator.userActivation && !navigator.userActivation.hasBeenActive) return undefined;
      ctx = new AudioContext();
      const guard = ctx.createDynamicsCompressor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(guard).connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }
  function voice(note, wave, volume) {
    const a = audio();
    if (!a) return undefined;
    const o = a.createOscillator();
    if (!waves.has(wave)) waves.set(wave, a.createPeriodicWave(new Float32Array(WAVES[wave].length + 1), new Float32Array([0, ...WAVES[wave]])));
    o.setPeriodicWave(waves.get(wave));
    o.frequency.value = hz(note);
    const g = a.createGain();
    g.gain.value = 0;
    let shape;
    if (wave === "voice") {
      const mouth = VOWELS.a.map(([f, much]) => { const b = a.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = 7; const m = a.createGain(); m.gain.value = much * 3; o.connect(b).connect(m).connect(g); return { b, m }; });
      shape = (v, glide = 0.05) => vowel(v).forEach(([f, much], i) => { mouth[i].b.frequency.setTargetAtTime(f, a.currentTime, glide); mouth[i].m.gain.setTargetAtTime(much * 3, a.currentTime, glide); });
      g.connect(master);
    } else o.connect(g).connect(master);
    o.start();
    return { a, o, g, shape, volume: Math.min(1, Math.max(0, volume)) * 0.5 };
  }
  const known = (wave) => { if (!(wave in WAVES)) throw new Error(`"${wave}" isn't a sound. Use ${Object.keys(WAVES).join(", ")}`); };
  const quiet = () => { for (const t of [...held]) t.stop(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) quiet(); });

  exa.sound = {
    hz,
    /** Runs fn as soon as sound is allowed: at once where it can, otherwise at the learner's first press anywhere. */
    begin(fn) { if (typeof fn !== "function") throw new Error("exa.sound.begin takes a function that starts the sound"); waiting.push(safely(fn)); speaker(); relabel(); wake(); },
    /** A note, or several at once, that rings and fades. */
    play(notes, { seconds = 1.2, wave = "piano", volume = 0.7, after = 0, vowel: said = "a" } = {}) {
      speaker();
      known(wave);
      const all = [notes].flat();
      all.forEach(hz);
      for (const n of all) {
        const v = voice(n, wave, volume / Math.sqrt(all.length));
        if (!v) return;
        v.shape?.(said, 0.001);
        const at = v.a.currentTime + Math.max(0, after);
        v.g.gain.setValueAtTime(0, at);
        v.g.gain.linearRampToValueAtTime(v.volume, at + 0.012);
        v.g.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
        v.o.stop(at + seconds + 0.05);
      }
    },
    /** A tone that goes on until stopped, whose pitch and loudness can follow the picture. */
    tone(note = 440, { wave = "soft", volume = 0.5, vowel: said = "a" } = {}) {
      vowel(said);
      speaker();
      known(wave);
      let at = { hz: hz(note), volume, vowel: said };
      let v;
      const tone = {
        get on() { return held.has(tone); },
        start() { if (held.has(tone)) return tone; held.add(tone); v = voice(at.hz, wave, at.volume); v?.shape?.(at.vowel, 0.001); v?.g.gain.setTargetAtTime(v.volume, v.a.currentTime, 0.02); return tone; },
        set(next) {
          at = { hz: next.hz === undefined ? at.hz : hz(next.hz), volume: next.volume ?? at.volume, vowel: next.vowel ?? at.vowel };
          vowel(at.vowel);
          if (!Number.isFinite(at.volume)) throw new Error("tone volume should be a number from 0 to 1");
          if (v && held.has(tone)) { if (next.vowel) v.shape?.(at.vowel); v.o.frequency.setTargetAtTime(at.hz, v.a.currentTime, 0.015); v.g.gain.setTargetAtTime(Math.min(1, Math.max(0, at.volume)) * 0.5, v.a.currentTime, 0.02); }
          return tone;
        },
        stop() { if (!held.delete(tone) || !v) return tone; v.g.gain.setTargetAtTime(0, v.a.currentTime, 0.03); v.o.stop(v.a.currentTime + 0.25); v = undefined; return tone; },
      };
      return tone;
    },
    /** A short knock, for a tick, a drop, a collision. */
    tick({ hz: pitch = 1100, volume = 0.5 } = {}) { exa.sound.play(pitch, { seconds: 0.07, wave: "sine", volume }); },
    /** Silences every tone still going. */
    stop: quiet,
  };

  /** Piano keys to press: mark() colours the ones that matter. */
  exa.keyboard = ({ x = 20, y = 250, w = exa.W - 40, h = 120, from = "C4", to = "B4", names = true, onpress } = {}) => {
    const midi = (n) => Math.round(69 + 12 * Math.log2(hz(n) / 440));
    const [lo, hi] = [midi(from), midi(to)];
    if (!(hi > lo) || hi - lo > 48) throw new Error("exa.keyboard needs from below to, at most four octaves apart");
    const LETTERS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    const nameOf = (m) => LETTERS[m % 12] + (Math.floor(m / 12) - 1);
    const all = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    const white = all.filter((m) => !LETTERS[m % 12].includes("#"));
    if (LETTERS[lo % 12].includes("#") || LETTERS[hi % 12].includes("#")) throw new Error("exa.keyboard starts and ends on a white key (C, D, E, F, G, A or B)");
    const wide = w / white.length;
    if (wide < 18) fixes.add(`The piano's keys are only ${Math.round(wide)}px wide: show fewer notes or make it wider`);
    const keys = new Map();
    const root = exa.group({});
    const marks = new Map();
    const looks = (m) => {
      const k = keys.get(m);
      const dark = LETTERS[m % 12].includes("#");
      const tone = marks.get(m);
      k.part.set({ fill: k.down ? "accent" : tone ?? (dark ? "ink" : "surface"), stroke: "axis" });
      k.name?.set({ tone: k.down || tone ? "surface" : "muted" });
    };
    const press = (m, loud = true) => {
      const k = keys.get(m);
      if (!k) return;
      if (loud) exa.sound.play(nameOf(m));
      k.down = (k.down ?? 0) + 1;
      looks(m);
      void exa.tween(0.28, () => {}).then(() => { k.down--; looks(m); });
    };
    const make = (m, px, kw, kh, dark) => {
      const part = exa.rect({ in: root, x: px, y, w: kw, h: kh, r: dark ? 4 : 6, fill: "surface", stroke: "axis", width: 1.25 });
      const name = names && !dark && wide >= 22 ? exa.text(nameOf(m).replace(/\d/, m % 12 === 0 ? "$&" : ""), { in: root, x: px + kw / 2, y: y + kh - 15, size: 12, align: "center", halo: false, on: true }) : undefined;
      keys.set(m, { part, name, x: px + kw / 2, y: y + kh * 0.62 });
      looks(m);
      part.click(() => { press(m); onpress?.(nameOf(m), hz(nameOf(m))); });
    };
    white.forEach((m, i) => make(m, x + i * wide, wide, h, false));
    all.filter((m) => LETTERS[m % 12].includes("#")).forEach((m) => make(m, x + white.filter((v) => v < m).length * wide - wide * 0.31, wide * 0.62, h * 0.6, true));
    const board = {
      /** Plays them on the keys, together, or one after another with `gap` seconds. */
      play(notes, { gap = 0 } = {}) {
        [notes].flat().forEach((n, i) => { if (!gap) press(midi(n)); else void exa.tween(Math.max(0.001, i * gap), () => {}).then(() => press(midi(n))); });
        return board;
      },
      mark(notes, tone = "accent") { for (const n of [notes].flat()) { if (!keys.has(midi(n))) throw new Error(`${n} isn't on this keyboard (${from} to ${to})`); marks.set(midi(n), tone); looks(midi(n)); } return board; },
      clear() { const was = [...marks.keys()]; marks.clear(); was.forEach(looks); return board; },
      /** The middle of a key, to draw lines or names from. */
      at(note) { const k = keys.get(midi(note)); if (!k) throw new Error(`${note} isn't on this keyboard (${from} to ${to})`); return { x: k.x, y }; },
      show(on) { root.show(on); return board; },
    };
    return board;
  };
});
