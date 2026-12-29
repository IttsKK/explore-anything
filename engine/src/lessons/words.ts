/** Words that say nothing about what a lesson is on. */
const STOP = new Set(
  "a an the and or of to in on for with without how why what when where which who is are was does do your you it its from into by at as vs about this that these those intro introduction basics basic lesson lessons quick more deeper part".split(" "),
);

/** "Graphs" and "graph" are the same subject; "process" and "analysis" keep their s. */
const stem = (w: string) => (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);

/** The words of a title or topic that carry its subject, lower-cased and stemmed, each once. */
export function wordsOf(text: string): string[] {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
  return [...new Set(words)];
}

/** Two spellings of one topic ("Supply & demand", "supply and demand") compare equal. */
export const topicKey = (topic: string): string => wordsOf(topic).join(" ") || topic.trim().toLowerCase();

/**
 * Titles on the same subject: they share two subject words, or every word of
 * the shorter one ("Fractions" and "Adding fractions").
 */
export function sameSubject(a: readonly string[], b: readonly string[]): boolean {
  const shared = a.filter((w) => b.includes(w)).length;
  return shared > 0 && shared >= Math.min(2, a.length, b.length);
}
