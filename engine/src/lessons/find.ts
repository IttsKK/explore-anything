import type { LessonSummary } from "@explore/protocol";
import { wordsOf } from "./words.ts";

/** A query word matches a lesson word it starts ("elastic" finds "elasticity"). */
const hits = (query: readonly string[], words: readonly string[]) => query.filter((q) => words.some((w) => w.startsWith(q))).length;

/**
 * Saved lessons matching a query, best first: words in the title or topic count
 * most, then chapter titles, then step titles. No query lists the most recent.
 */
export function findLessons(all: readonly LessonSummary[], query = "", limit = 8): LessonSummary[] {
  const lessons = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const q = wordsOf(query);
  if (!q.length) return lessons.slice(0, limit);
  const scored = lessons.map((l) => {
    const score = 3 * hits(q, wordsOf(`${l.title} ${l.topic ?? ""}`)) + 2 * hits(q, wordsOf(l.chapters.join(" "))) + hits(q, wordsOf(l.outline.join(" ")));
    return { l, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.l);
}
