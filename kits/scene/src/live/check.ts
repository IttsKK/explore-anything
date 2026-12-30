import type { CheckInput, CheckReport } from "@explore/kit-core";
import { framePage, iconsIn, newKey, SANDBOX, seal, themeOf, type Range } from "./frame.ts";

interface Seen {
  when: string;
  numbers: string[];
  out: Record<string, number | null>;
}

interface Report {
  errors: string[];
  fix: string[];
  warnings: string[];
  seen: Seen[];
  /** As the step opens. */
  buttons: { shown: string[]; hidden: string[] };
  /** Hues drawn in any setting: degrees ("26", or "26d" for a dark one) or "grey". */
  hues?: string[];
  /** The scene at several moments on one sheet, as a data URL. */
  picture?: string;
  /** A walkthrough plays as the step opens. */
  opens?: boolean;
  /** Nothing in the picture to press, drag, hold or type. */
  idle?: boolean;
  /** What its walkthrough says, start to finish. */
  told?: string[];
  /** Sentences it tested against its own model and found true. */
  proved?: string[];
  /** What the status said after each button with a slider at either end. */
  elsewhere?: string[];
  /** Each sum shown on the way along the sliders, and at which setting. */
  sums?: [string, string][];
  /** Words after a 1 that may be a plural, and where. */
  ones?: [string, string][];
  /** Nothing is on screen that the step before didn't show. */
  same?: boolean;
}

/** Buttons the text sends the learner to that aren't there when the step opens. */
export function missingButtons(text: string, { shown, hidden }: Report["buttons"]): string[] {
  const has = (list: string[], name: string) => list.some((b) => b.trim().toLowerCase() === name.toLowerCase());
  const named = [...text.matchAll(/(press(?:ing)?\s+)?\*\*([^*]+)\*\*/gi)].map((m) => ({ told: !!m[1], name: m[2]!.trim() }));
  // Play is Explore Anything's own button beside a slider.
  const gone = named.filter(({ told, name }) => !has(shown, name) && (has(hidden, name) || (told && !/^(play|continue|check)$/i.test(name))));
  return [...new Set(gone.map(({ name }) => `The text says to use "${name}", but no button reads that when this step opens (${shown.length ? "there: " + shown.join(", ") : "there are none"})`))];
}

/** A question about what will happen, asked beside the button that shows it. */
export function peeks(question: CheckInput["question"], plays: NonNullable<CheckInput["plays"]>, { shown }: Report["buttons"], code = "exa.guess("): string[] {
  if (!question) return [];
  const ahead = /\b(would|will|going to|happens?|predict|guess)\b/i.test(question.prompt);
  if (question.type === "choice" && ahead && shown.length) return [`The learner can press "${shown[0]}" and see the answer before choosing. Make the task type "predict": buttons wait until they answer. Draw the answer they tap with exa.guess, then have reveal:[{do:"set",values:{…}}] set a hidden value your code watches, so the real thing does it`];
  if (question.type === "predict" && !plays.some((p) => p.when === "at the reveal")) return [`Nothing happens in the picture once they predict. Give the task reveal:[{do:"set",values:{…}}] with a hidden value your code watches, and play what really happens`];
  if (question.type === "predict" && !code.includes("exa.guess(")) return ["Tapping an answer changes nothing in the picture. If the answers are ways it could go, draw the tapped one as a single faint dashed path: exa.guess(n => …), n from 1, 0 to clear it"];
  return [];
}

/** Which hues, in degrees, a colour word can mean. Wide on purpose: only a plain mismatch is worth an edit. */
const WORDS: [RegExp, (h: number, dark: boolean) => boolean][] = [
  [/\b(red|crimson|scarlet)\b/i, (h) => h <= 20 || h >= 335],
  [/\borange\b/i, (h) => h >= 12 && h <= 45],
  [/\b(yellow|golden?)\b/i, (h) => h >= 34 && h <= 72],
  [/\bgreen\b/i, (h) => h >= 70 && h <= 178],
  [/\bblue\b/i, (h) => h >= 178 && h <= 262],
  [/\b(purple|violet|plum|magenta)\b/i, (h) => h >= 240 && h <= 335],
  [/\bpink\b/i, (h) => h >= 290 || h <= 15],
];

/** Colours the text sends the learner to look for that the picture never shows. */
export function missingColours(text: string, hues: string[]): string[] {
  if (!hues.length) return [];
  const drawn = hues.filter((h) => h !== "grey").map((h) => [parseInt(h, 10), h.endsWith("d")] as const);
  const gone = WORDS.flatMap(([word, is]) => (word.test(text) && !drawn.some(([h, dark]) => is(h, dark)) ? [word.exec(text)![0].toLowerCase()] : []));
  return gone.length ? [`The text says ${gone.join(" and ")}, but nothing ${gone.length > 1 ? "in those colours" : gone[0]} is drawn in any setting. Draw it in that colour (real things: red, orange, yellow, green, blue, purple, pink, brown…) or drop the word`] : [];
}

// Endless loops stop themselves long before this. A slow computer working through a fluid isn't a broken scene (agents give up at 30 s).
const LONGEST_MS = 25_000;
/** "1 knots", "1 boats": a plural after a number that came down to one. */
export function oneMany(text: string): string | undefined {
  return [...text.matchAll(/(?:^|[^\d.,:/×$£€+−-])(1 ([a-z]{3,}s))\b/g)].find(([, , word = ""]) => !/(ss|us|is|ous)$|^(plus|minus|times|has|was|does|gets|means|equals|makes|gives|goes|stays|needs|takes|series|lens|yes|always|across|towards|less)$/.test(word))?.[1];
}

/**
 * A sum on screen whose own figures don't add up, because each was rounded alone: "$1,610 − $1,232 = $379".
 * Only a slip of rounding counts. Further out than that, it's in mixed units or says something else.
 */
export function sumOff(text: string): string | undefined {
  if (/[≈~×*÷/^]|about/.test(text)) return;
  const figure = String.raw`[−-]?[$£€]?\d[\d,]*(?:\.\d+)?`;
  const word = String.raw`[^\d=+−≠<>-]{0,24}`;
  const found = new RegExp(`(${figure}(?:${word}\\s[+−-]\\s${word}${figure})+)${word}=\\s?${word}(${figure})`).exec(text);
  if (!found?.[1] || !found[2]) return;
  const read = (s: string) => Number(s.replace(/[$£€,]/g, "").replace("−", "-"));
  const places = (s: string) => /\.(\d+)/.exec(s)?.[1]?.length ?? 0;
  const parts = [...found[1].matchAll(new RegExp(`(^|\\s[+−-]\\s)${word}?(${figure})`, "g"))].map(([, sign = "", value = ""]) => ({ sign, value }));
  const result = found[2];
  const all = [...parts.map((p) => p.value), result];
  const least = 10 ** -Math.min(...all.map(places));
  const sum = parts.reduce((total, p) => total + (/[−-]/.test(p.sign) ? -1 : 1) * read(p.value), 0);
  const off = Math.abs(sum - read(result));
  const mixed = new Set(all.map(places)).size > 1;
  return !mixed && off > least * 0.5 && off < least * (parts.length + 0.5) ? found[0].trim() : undefined;
}

/** A frame that hasn't said hello by now never started, which is no fault of the code in it. */
const START_MS = 5_000;
/** A second run to compare with: not worth waiting long for. */
const TRIAL_MS = 6_000;
const UNCHECKED = "Explore Anything couldn't start its check this time, so nobody has tried this scene: the code isn't to blame, and it's on screen as written. Read it over once";
/** A direction, a comparison or a piece of advice: easy to get backwards, and the scene itself can settle it. */
const CLAIM = /\b(\w{3,}er than|harder|easier|faster|slower|sooner|later|longer|shorter|bigger|smaller|stronger|weaker|higher|lower|closer|further|farther|more|less|fewer|most|least|barely|hardly|never|always|only|toward|towards|away|backward|backwards|forward|forwards|opposite|left|right|same|twice|half|double|times|nearly|almost)\b/i;
/** Sentences that make a claim the scene hasn't been asked to prove. */
export function claimsIn(text: string, proved: readonly string[]): string[] {
  const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
  const done = proved.map(plain);
  const all = text.replace(/\*\*|\$\{[^}]*\}/g, "").split(/(?<=[.!?])\s+/).map((t) => t.trim()).filter((t) => CLAIM.test(t) && !t.endsWith("?"));
  return [...new Set(all)].filter((t) => !done.some((d) => d && (plain(t).includes(d) || d.includes(plain(t))))).slice(0, 8);
}
const AGAIN = "This step plays the last step's walkthrough over again, captions and all. Give it beats of its own: edit the exa.walk, or have a hidden value pick the beats";
/** What each scene's walkthrough said when it was last tried, to notice one played twice. */
const told = new Map<string, string>();
const SILENT = "The text says to watch, and the code has a walkthrough, but none plays as this step opens, so they would sit in front of a still picture. Call exa.walk at the top of the code or for this step's starting values, or drop the word";
const IDLE = "There is nothing to do here: no slider, button or part to touch, so it's a video at best. Give them the one thing this turns on to change themselves (how hard a driver brakes, how fast the top spins), including the setting where it stops being true, and tell them so in the picture";
const STILL = "This step opens on the same picture as the one before. Give it something of its own: set a hidden stage value and have the code draw, hide or change what this step is about";
/** Longest list of what the picture says, so the reply stays short. */
const SAID = 9;

/**
 * Runs a scene out of sight before the learner gets it: at its starting values, with each
 * slider at both ends, and after each button, in fast-forward. Mistakes that would break it
 * come back as errors; crowding and stray colours as warnings; and what it says on screen
 * comes back as text, so the author can check the numbers against what they know.
 */
export async function checkScene({ state, moved, format, at, text = "", plays = [], question, before, reads }: CheckInput): Promise<CheckReport> {
  const s = state as { code: string; wide?: boolean; params: Record<string, number>; ranges: Record<string, Range> };
  const cases: { when: string; values: Record<string, number>; all?: true }[] = [{ when: "at the start", values: { ...s.params } }];
  for (const name of moved) {
    const range = s.ranges[name];
    if (!range || !(name in s.params)) continue;
    for (const v of [range.min, range.max]) if (v !== s.params[name]) cases.push({ when: `at ${name} = ${format(name, v)}`, values: { ...s.params, [name]: v } });
  }
  // All of them low, and all of them high: things that keep apart one slider at a time can still meet.
  const several = moved.filter((n) => s.ranges[n] && n in s.params);
  if (several.length > 1) for (const [end, word] of [["min", "lowest"], ["max", "highest"]] as const)
    cases.push({ when: `with every slider at its ${word}`, values: { ...s.params, ...Object.fromEntries(several.map((n) => [n, s.ranges[n]![end]])) }, all: true });
  if (several.length === 2) for (const [a, b] of [several, [...several].reverse()] as string[][])
    cases.push({ when: `with ${a} at its lowest and ${b} at its highest`, values: { ...s.params, [a!]: s.ranges[a!]!.min, [b!]: s.ranges[b!]!.max }, all: true });
  const icons = await iconsIn(s.code);
  /** Runs the scene in a frame of its own: `ask` once it's ready, until the reply of that `type`. */
  const inFrame = async <T>(ask: Record<string, unknown>, type: string, late: (early: string[]) => T | undefined): Promise<T | undefined> => {
    const key = newKey();
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", SANDBOX);
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    // Laid out at the usual size but behind everything: off-screen frames are throttled by some engines.
    frame.style.cssText = `position:fixed;left:0;top:0;width:${s.wide ? 824 : 490}px;height:430px;border:0;opacity:0;pointer-events:none;z-index:-1`;
    seal();
    frame.srcdoc = framePage(s.code, { key, values: s.params, ranges: s.ranges, check: true, icons, ...(s.wide ? { wide: true } : {}) }, themeOf(at));
    return await new Promise<T | undefined>((resolve) => {
      const early: string[] = [];
      const end = (r?: T) => {
        clearTimeout(timer);
        clearTimeout(start);
        removeEventListener("message", hear);
        resolve(r);
      };
      const hear = (e: MessageEvent) => {
        if (e.source !== frame.contentWindow || e.data?.exa !== key) return;
        clearTimeout(start);
        if (e.data.type === "error") early.push(String(e.data.message));
        if (e.data.type === "ready") frame.contentWindow?.postMessage(ask, "*");
        if (e.data.type === type) end(e.data);
      };
      const start = setTimeout(() => end(), START_MS);
      const timer = setTimeout(() => end(late(early)), type === "report" ? LONGEST_MS : TRIAL_MS);
      addEventListener("message", hear);
      at.append(frame);
    }).finally(() => frame.remove());
  };
  const attempt = () => inFrame<Report>({ type: "check", cases, plays, options: question?.options ?? 0, was: before?.code === s.code ? before.params : undefined }, "report", (early) => ({ errors: early.length ? early : ["The scene didn't finish running: look for a loop that never ends or very heavy work per frame"], fix: [], warnings: [], seen: [], buttons: { shown: [], hidden: [] } }));
  const report: Report = (await attempt()) ?? (await attempt()) ?? { errors: [], fix: [], warnings: [UNCHECKED], seen: [], buttons: { shown: [], hidden: [] } };

  const sayer = (x: { code?: unknown; params?: unknown }) => `${JSON.stringify(x.params)}${String(x.code)}`;
  const words = (report.told ?? []).join(" ");
  const again = !!words && !!before && told.get(sayer(before)) === words;
  if (words) told.set(sayer(s), words);
  const claims = claimsIn([text, words, ...[...s.code.matchAll(/exa\.status\(\s*(["'`])((?:(?!\1).)*)\1/g)].map((m) => m[2]!)].join(" "), report.proved ?? []);

  // "Up there gravity is still {g}" stops being true once a button changes g.
  const [first, ...others] = report.seen.filter((r) => !r.when.startsWith("probe"));
  const drifts = [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].flatMap((name) => {
    const then = others.find((r) => r.when.startsWith("after") && r.out[name] !== undefined && r.out[name] !== first?.out[name]);
    return then ? [`{${name}} in the text changes ${then.when} (${first?.out[name] ?? "empty"} → ${Math.round((then.out[name] ?? 0) * 100) / 100}). If the sentence is only true at the start, write the number itself`] : [];
  });

  // 0.41 shown as "0%": the scene reported a share where its readout counts in percent.
  const shares = [...new Set(report.seen.flatMap((r) => Object.keys(r.out)))].filter((name) => {
    const all = report.seen.map((r) => r.out[name]).filter((v) => typeof v === "number");
    return format(name, 50) === "50%" && all.some((v) => v % 1 !== 0) && all.every((v) => v >= 0 && v <= 1);
  }).map((name) => `${name} is a share (${report.seen.map((r) => r.out[name]).find((v) => typeof v === "number" && v % 1 !== 0)?.toFixed(2)}), so its readout shows about 0%. Report it in percent: exa.out({${name}: 100 * …})`);

  // Sliders that do nothing in this step. Where a picture keeps moving no two moments match, so the scene is run
  // afresh with each one moved, and everything it shows compared with a run where it wasn't.
  const idle = new Set<string>();
  const sliders = moved.filter((n) => cases.some((c) => c.values[n] !== s.params[n]));
  if (sliders.length && !report.errors.length && !/exa\.(fluid|sound|input|typing)\b/.test(s.code)) {
    const play = (values: Record<string, number>) => inFrame<{ seen: number[] }>({ type: "trial", start: s.params, values, plays, reads: reads ?? [] }, "tried", () => undefined);
    const plain = await play({});
    for (const n of plain ? sliders : []) {
      const range = s.ranges[n]!, now = s.params[n]!;
      // The far end first: one difference settles it. Alike there, it still has the other end to matter at.
      const ends = [range.max, range.min].filter((v) => v !== now).sort((a, b) => Math.abs(b - now) - Math.abs(a - now));
      let same = true;
      for (const v of ends) if (same) same = String((await play({ [n]: v }))?.seen) === String(plain!.seen);
      if (same) idle.add(n);
    }
  }
  for (const n of moved) if (!/\bexa\.v\b(?!\s*\.)/.test(s.code) && !new RegExp(`\\b${n}\\b`).test(s.code)) idle.add(n);
  const chapters = /\bchapter \d/i.test(`${text} ${s.code}`) ? ["It sends them to a chapter by its number, which they may not find: say what it shows (\"the collapse, two steps on\"), or leave it out"] : [];

  const said: string[] = [];
  for (const { when, numbers, out } of report.seen) {
    const outs = Object.entries(out).map(([k, v]) => `${k} = ${v === null ? "—" : Math.round(v * 1000) / 1000}`);
    if (numbers.length || outs.length) said.push(`${when}: ${[...numbers.map((n) => JSON.stringify(n)), ...outs].join(", ")}`.slice(0, 320));
  }
  const wrong = (report.sums ?? []).map(([t, at]) => [sumOff(t), at] as const).find(([t]) => t);
  const one = (report.ones ?? []).map(([t, at]) => [oneMany(t), at] as const).find(([t]) => t);
  const plural = one ? [`At ${one[1]} it says "${one[0]}": one of them takes no s`] : [];
  const sums = wrong ? [`At ${wrong[1]} it shows "${wrong[0]}", which doesn't add up: each figure was rounded alone. Round the parts first, then work the result out from those`] : [];
  return { idle: [...idle], ...(report.picture ? { picture: report.picture } : {}), errors: report.errors.slice(0, 5), fix: [...(again ? [AGAIN] : []), ...sums, ...(report.opens === false && !question && /(^|[.!?:]\s+)Watch\b/.test(text) && s.code.includes("exa.walk(") ? [SILENT] : []), ...(report.idle && !question && !moved.length && (s.wide || report.told?.length) ? [IDLE] : []), ...peeks(question, plays, report.buttons, s.code), ...shares, ...chapters, ...missingButtons(text, report.buttons), ...missingColours(text, report.hues ?? []), ...(report.same && !question ? [STILL] : []), ...report.fix.filter((f) => ![...idle].some((n) => f.startsWith(`Moving "${n}"`)))].slice(0, 6), warnings: [...(report.same && question ? [STILL] : []), ...plural, ...drifts, ...report.warnings].slice(0, 6), start: report.seen.find((r) => r.when === "at the start")?.out ?? {}, said: [...said.slice(0, SAID), ...(report.elsewhere ?? []).slice(0, 14).map((t) => t.slice(0, 340))], claims, ...(report.warnings[0] === UNCHECKED ? {} : { publishes: Object.keys(Object.assign({}, ...report.seen.map((r) => r.out))) }) };
}
