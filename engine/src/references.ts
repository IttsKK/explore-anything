import type { LessonStep, Stage } from "@explore/protocol";

/**
 * The things a step's words can point at ("this curve", "the arrow"), and where
 * kits keep them: arrays in a component's state ("functions", "points"), shapes
 * tagged with a kind ("arrow"), or whole components (a plot is "the graph").
 */
const KINDS: Record<string, { keys?: string[]; kinds?: string[]; components?: RegExp }> = {
  curve: { keys: ["functions", "curves"] },
  line: { keys: ["functions", "guides", "segments", "lines"], kinds: ["line"] },
  point: { keys: ["points", "markers", "dots"], kinds: ["dot", "point"] },
  dot: { keys: ["points", "markers", "dots"], kinds: ["dot", "point"] },
  arrow: { keys: ["vectors", "arrows", "jumps", "edges"], kinds: ["arrow"] },
  vector: { keys: ["vectors"] },
  circle: { keys: ["circles"], kinds: ["circle"] },
  graph: { components: /plot|graph/ },
  plot: { components: /plot|graph/ },
};

const NOUN = new RegExp(`\\b(this|that|the)\\s+(${Object.keys(KINDS).join("|")})\\b(?!s)`, "gi");
/** Words right after the noun that say which one: "the point where they cross", "the line y = 2x". */
const NAMED = /^\s*(\(|:|=|y\s*=|(labell?ed|marked|named|called|for|of|through|where|that|which|whose|showing|on|at|from|between)\b)/i;

interface Found {
  count: number;
  labels: string[];
}

/** How many of a kind of thing the stage shows, with their labels. */
function countOf(noun: string, stage: Stage): Found {
  const spec = KINDS[noun]!;
  const found: Found = { count: 0, labels: [] };
  const add = (entry: unknown) => {
    found.count++;
    const label = (entry as { label?: unknown }).label;
    if (typeof label === "string" && label.trim()) found.labels.push(label.trim());
  };
  const walk = (value: unknown, key?: string): void => {
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        if (key && spec.keys?.includes(key)) add(entry);
        else if (spec.kinds?.includes(String((entry as { kind?: unknown }).kind))) add(entry);
        walk(entry);
      }
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  for (const item of stage.items) {
    if (spec.components) {
      if (spec.components.test(item.kind)) add(item.state);
    } else walk(item.state);
  }
  return found;
}

/** Words before a noun that don't say which one. */
const BARE = new Set(["this", "that", "the", "each", "every", "both", "either", "which", "what", "one", "other", "another"]);

/**
 * The step already said which one before pointing at it: introduced it ("drawn as an
 * arrow… the arrow grows") or named it ("the demand curve… this curve").
 */
function introduced(before: string, noun: string): boolean {
  for (const m of before.replace(/\*/g, "").matchAll(new RegExp(`([\\p{L}\\p{N}'’|⟩]+)\\s+${noun}\\b`, "giu"))) if (!BARE.has(m[1]!.toLowerCase())) return true;
  return false;
}

/**
 * Words that point at one thing ("what happens along this curve?") while the
 * visual shows several of that kind, without saying which: the learner can't
 * tell what the question is about. "this"/"that" anywhere; "the" only in the
 * question, where it has to stand on its own. A warning each, naming what's on screen.
 */
export function vagueReferences(step: LessonStep, stage: Stage): string[] {
  const fields: [string, string, boolean][] = [["text", step.text, false]];
  if (step.task) fields.push(["task.prompt", step.task.prompt, true]);
  const out: string[] = [];
  let read = "";
  for (const [where, text, question] of fields) {
    const seen = new Set<string>();
    for (const m of text.matchAll(NOUN)) {
      const noun = m[2]!.toLowerCase();
      if (!question && m[1]!.toLowerCase() === "the") continue;
      if (seen.has(noun) || NAMED.test(text.slice(m.index + m[0].length)) || introduced(read + " " + text.slice(0, m.index), noun)) continue;
      const { count, labels } = countOf(noun, stage);
      if (count < 2) continue;
      seen.add(noun);
      const which = labels.length ? ` (${labels.slice(0, 4).map((l) => `"${l}"`).join(", ")})` : "";
      const example = labels[0] ? `"the ${labels[0].toLowerCase()} ${noun}"` : `its label or colour`;
      out.push(`${where}: "${m[0]}" points at one ${noun}, but the visual shows ${count}${which}, so the learner can't tell which you mean. Name it (${example}).`);
    }
    read += " " + text;
  }
  return out;
}
