import type { KitManifest } from "@explore/protocol";

export interface Entry {
  id: string;
  type: "component" | "technique" | "recipe" | "toolbox";
  use: string;
  terms: string[];
  fallback?: boolean;
  /** Names of the one thing it models: said in a search, it comes first. */
  subject?: string[];
  requires?: string[];
  walkthrough?: { at: Record<string, number>; observe: string }[];
}

// Keep application vocabulary separate from the benchmark questions.
const vocabulary: Record<string, string[]> = {
  "sketch.drawing": ["moving objects", "propagation", "wave", "spacing", "motion", "mechanism", "cutaway", "illustration", "machine", "engine", "rotation", "wing", "airflow", "airplane", "plane", "flight", "lift", "fly", "colour", "palette", "hue", "anatomy", "temperature", "cooling", "heat", "air", "fridge", "refrigeration", "gear", "hydraulic"],
  "diagram.scene": ["waiting list", "crowd", "seating", "ticket holders", "applicants", "parallel", "worker", "gpu", "array", "processor", "batch", "probability", "quantum", "qubit", "measurement", "count", "pairs", "handshake", "league", "round robin", "tournament", "teams"],
  "flow.distribution": ["allocation", "spending", "spend", "savings", "multiplier", "income", "budget", "split", "recipient", "allocate", "redistribute", "money", "divide", "wealth", "share"],
  "flow.sequence": ["exchange", "client", "server", "message", "protocol", "ssh", "authentication", "encryption", "connection", "latency"],
  "flow.chart": ["route", "network", "packet", "branch", "cycle", "process"],
  "math.numberline": ["negative", "decimal", "interval", "inequality"],
  "math.plot": ["plot", "curve", "derivative", "calculus", "function", "rate"],
  "math.market": ["supply", "demand", "supply and demand", "price ceiling", "market clearing", "equilibrium price"],
  "math.geometry": ["triangle", "polygon", "angle", "compass"],
  "math.vectors": ["force", "vector", "matrix"],
  "physics.world": ["trajectory", "gravity", "orbit", "projectile", "friction", "ramp", "falling", "velocity", "throw", "moon", "drag", "astronaut", "space station", "satellite"],
  "camera.photo": ["photography", "portrait", "exposure", "grain", "blurry", "bokeh", "shutter", "iso", "background"],
  "camera.optics": ["aperture", "focal", "focus", "lens", "rays"],
};
const stop = new Set("a an about and are as at be by can do does explain for from get how i in is it me my of on or show simple simply tell the their this to what when where which why with work works".split(" "));
function words(text: string): string[] {
  return [...new Set((text.toLowerCase().replaceAll("color", "colour").match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => !stop.has(word))
    .map((word) => word.length > 4 ? word.replace(/(?<!s)s$/, "") : word))];
}

export function componentEntries(kits: readonly KitManifest[]): Entry[] {
  return kits.flatMap((kit) => kit.components.map((component): Entry => {
    const id = kit.id + "." + component.type;
    return {
      type: "component", id,
      use: id === "sketch.drawing"
        ? 'Animated schematic — drive positions, colors and labels from one time control. For moving parts and waves. Request kinds:["sketch.drawing"].'
        : id === "math.market"
        ? "Supply and demand curves: equilibrium, price ceiling, shortage, shifts. A graph only: to show who gets in and who misses out, write a live scene."
        : component.title + " — " + component.goodFor.join(". "),
      terms: [...(vocabulary[id] ?? []), ...(component.aliases ?? []), ...(component.subject ?? [])],
      subject: component.subject,
      fallback: id === "sketch.drawing",
    };
  }));
}

/** Whether a search says the name of the one thing this models ("Rubik's cube F2L"). */
export function names(entry: Entry, query: string): boolean {
  const said = " " + words(query).join(" ") + " ";
  return entry.subject?.some((name) => said.includes(" " + words(name).join(" ") + " ")) ?? false;
}

/** What's made for the very thing a question names, and how to use it. Agents that see only this line can go on from it. */
export function madeFor(parts: Entry[], ...said: (string | undefined)[]) {
  return parts.filter((p) => names(p, said.join(" "))).map(({ id, type, use }) => ({
    id, type, use: `Made for exactly this, so start here: list_kits({kinds:["${id}"]}), then open_lesson. ${use}`,
  }));
}

/** Build once per session. Posting lists contain metadata only. */
export function createSearch(entries: Entry[]) {
  const index = new Map<string, Map<Entry, number>>();
  const fallback = entries.find((entry) => entry.fallback);
  const ids = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error("Duplicate discovery ID " + entry.id);
    ids.add(entry.id);
    const add = (token: string, weight: number) => {
      if (!token) return;
      const list = index.get(token) ?? new Map<Entry, number>();
      list.set(entry, Math.max(weight, list.get(entry) ?? 0));
      index.set(token, list);
    };
    if (entry.type === "recipe") {
      // Explanatory copy can mention exclusions. Index explicit terms as whole phrases.
      for (const term of [...entry.terms, entry.id]) {
        // A matching phrase competes with each individual word on a general component.
        const phrase = words(term);
        add(phrase.join(" "), 6 * Math.min(phrase.length, 3));
      }
    } else {
      for (const word of words(entry.use)) add(word, 1);
      for (const word of words(entry.terms.join(" "))) add(word, 4);
      for (const word of words(entry.id)) add(word, 5);
    }
  }
  const phraseLengths = new Set([...index.keys()].map(key => key.split(" ").length));
  const exact = new Map(entries.map(entry => [entry.id, entry]));
  return (query: string) => {
    const scores = new Map<Entry, number>();
    const tokens = words(query);
    const keys = new Set(tokens);
    for (const length of phraseLengths) {
      if (length === 1) continue;
      for (let i = 0; i + length <= tokens.length; i++) keys.add(tokens.slice(i, i + length).join(" "));
    }
    for (const word of keys) {
      const hits = index.get(word);
      if (!hits) continue;
      const rarity = Math.log(1 + entries.length / hits.size);
      for (const [entry, weight] of hits) scores.set(entry, (scores.get(entry) ?? 0) + weight * rarity);
    }
    const named = exact.get(query.trim().toLowerCase());
    if (named) scores.set(named, Infinity);
    const matches = [...scores.keys()].sort((a, b) => scores.get(b)! - scores.get(a)! || a.id.localeCompare(b.id)).slice(0, 5);
    // Offer custom drawing for unfamiliar subjects, never as an automatic
    // alternative to a matched model. Keep it available on explicit lookup.
    const specialist = matches.find(entry => entry.type === "component" && !entry.fallback);
    if (specialist && fallback && named !== fallback && scores.get(specialist)! > (scores.get(fallback) ?? 0)) {
      const i = matches.indexOf(fallback);
      if (i >= 0) matches.splice(i, 1);
    }
    if (!specialist && fallback && !matches.includes(fallback)) {
      if (matches.length === 5) matches.pop();
      matches.push(fallback);
    }
    // A scene is how most questions about people and things are best shown, so it's always on offer.
    const scene = exact.get("scene.live");
    if (scene && !named && specialist && !matches.includes(scene)) matches.splice(Math.min(matches.length, 4), 1, scene);
    const results: { id: string; type: Entry["type"]; use: string; requires?: string[]; fallback?: boolean }[] = [];
    for (const { id, type, use, requires } of matches) {
      const next = { id, type, requires, use: use.slice(0, 160), ...(fallback?.id === id && !scores.has(fallback) ? { fallback: true } : {}) };
      if (Buffer.byteLength(JSON.stringify([...results, next])) <= 2000) results.push(next);
    }
    return results;
  };
}

