// Checks on a whole lesson file that the engine can't make yet, because they read a kit's own
// notation (a concept kit's `parts` text) or the lesson as a whole. Run by `pnpm lesson check`
// on every lesson, built or prototype. Each returns warnings.

/** Meter and probe kinds: one instrument the learner should see move, not several swapped. */
const METER = /meter$|^probe$/;

/**
 * A lesson that turns `present` on and off across two or more meters (or probes) of the same
 * kind fakes one moving meter: the learner sees one vanish and another land, not the meter
 * travel, and nothing says it's the same instrument. Kits with a movable probe offer it
 * instead (circuit: "V voltmeter, across L1 L2 L3, at $a"). Reads parts written as the
 * circuit's text ("V1 voltmeter, across L1, present $b; …") or as objects
 * ({ id, kind, present }), anywhere in an item's state.
 */
export function fakedProbes(lesson) {
  const out = [];
  lesson.steps.forEach((step, i) => {
    for (const change of step.changes ?? []) {
      for (const item of [...(change.items ?? []), ...(change.do === "update" && change.state ? [{ id: change.id, state: change.state }] : [])]) {
        const toggled = new Map();
        for (const part of partsIn(item.state)) {
          if (!METER.test(part.kind) || !("present" in part) || part.present === true || part.present === "true") continue;
          toggled.set(part.kind, [...(toggled.get(part.kind) ?? []), part.id]);
        }
        for (const [kind, ids] of toggled) {
          if (ids.length < 2) continue;
          out.push(`step ${i + 1} warning: ${item.id ?? "an item"} switches ${ids.length} ${kind}s on and off with present (${ids.join(", ")}) to show one ${kind} in different places. The learner sees one vanish and another appear, not a meter that moves. Draw one ${kind} that moves instead (circuit: "V ${kind}, across L1 L2 L3, at $a", with a value the learner or a goal moves).`);
        }
      }
    }
  });
  return out;
}

/** Parts described in an item's state, wherever they are: [{ id, kind, present? }]. */
function partsIn(state, depth = 0) {
  if (!state || typeof state !== "object" || depth > 3) return [];
  const out = [];
  for (const [key, v] of Object.entries(state)) {
    if (key === "parts" && typeof v === "string") out.push(...parseParts(v));
    else if (key === "parts" && Array.isArray(v)) out.push(...v.filter((p) => p && typeof p.kind === "string").map((p) => ({ ...p, id: p.id ?? "?" })));
    else if (typeof v === "object") out.push(...partsIn(v, depth + 1));
  }
  return out;
}

/** "V1 voltmeter, across L1, present $b; L2 bulb" → [{ id: "V1", kind: "voltmeter", across: "L1", present: "$b" }, …] */
export function parseParts(text) {
  return text
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [head, ...fields] = p.split(",").map((f) => f.trim());
      const [id, kind = ""] = head.split(/\s+/);
      const part = { id, kind };
      for (const f of fields) {
        const [name, ...rest] = f.split(/\s+/);
        part[name] = rest.length ? rest.join(" ") : true;
      }
      return part;
    });
}
