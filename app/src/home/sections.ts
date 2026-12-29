import type { LessonGroup } from "@explore/engine";
import type { LessonSummary } from "@explore/protocol";

/** A run of lessons on home under one quiet heading (or none). */
export interface Section {
  key: string;
  /** A subject several lessons share ("Supply and demand"); "Other lessons"; or none at the top. */
  title?: string;
  lessons: LessonSummary[];
}

const newest = (a: LessonSummary, b: LessonSummary) => b.updatedAt.localeCompare(a.updatedAt);

/**
 * Home's layout from the engine's groups, kept light: a subject with two or more
 * lessons gets a heading; lessons on a subject of their own share one section,
 * where its newest lesson falls (headed "Other lessons" unless it comes first).
 * Every quick look, on any subject, folds into one row at the end.
 */
export function sectionsOf(groups: readonly LessonGroup[]): { sections: Section[]; quick: LessonSummary[] } {
  const sections: Section[] = [];
  let others: Section | undefined;
  for (const g of groups) {
    if (g.lessons.length >= 2) sections.push({ key: g.key, title: g.name, lessons: g.lessons });
    else if (g.lessons.length === 1) {
      if (!others) sections.push((others = { key: "others", lessons: [] }));
      others.lessons.push(g.lessons[0]!);
    }
  }
  if (others && sections[0] !== others) others.title = "Other lessons";
  others?.lessons.sort(newest);
  const quick = groups.flatMap((g) => g.quick).sort(newest);
  return { sections, quick };
}
