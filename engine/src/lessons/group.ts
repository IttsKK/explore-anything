import type { LessonSummary } from "@explore/protocol";
import { sameSubject, topicKey, wordsOf } from "./words.ts";

/** Lessons on one subject, as home shows them. */
export interface LessonGroup {
  /** Stable while lessons come and go: the topic, or the group's first lesson. */
  key: string;
  name: string;
  /** Lessons worth a row of their own, newest first. */
  lessons: LessonSummary[];
  /** Quick looks (never started, or left within a couple of minutes), folded into one row, newest first. */
  quick: LessonSummary[];
  updatedAt: string;
}

/** The trailing group that gathers quick looks with no subject to sit under. */
export const QUICK_GROUP = "quick";

const newest = (a: LessonSummary, b: LessonSummary) => b.updatedAt.localeCompare(a.updatedAt);

/**
 * Groups lessons by subject. Lessons with a topic group by it, and lessons on
 * different topics never share a group; lessons without one (older ones) join
 * whichever they share title words with. A group of one is just that lesson.
 */
export function groupLessons(all: readonly LessonSummary[]): LessonGroup[] {
  const list = [...all].sort(newest);
  const parent = list.map((_, i) => i);
  const topics = list.map((l) => (l.topic ? topicKey(l.topic) : undefined));
  const words = list.map((l) => wordsOf(l.topic ?? l.title));
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  const join = (i: number, j: number) => {
    const a = root(i);
    const b = root(j);
    if (a === b || (topics[a] && topics[b] && topics[a] !== topics[b])) return;
    parent[b] = a;
    topics[a] ??= topics[b];
  };
  const pairs = (test: (i: number, j: number) => boolean) => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (test(i, j)) join(i, j);
  };
  // Same topic first, so a lesson without one can't pull two topics together.
  pairs((i, j) => !!list[i]!.topic && !!list[j]!.topic && topicKey(list[i]!.topic!) === topicKey(list[j]!.topic!));
  pairs((i, j) => !(list[i]!.topic && list[j]!.topic) && sameSubject(words[i]!, words[j]!));

  const members = new Map<number, LessonSummary[]>();
  list.forEach((l, i) => members.set(root(i), [...(members.get(root(i)) ?? []), l]));
  const groups = [...members.values()].map(toGroup);
  // Quick looks on a subject of their own gather at the end rather than each taking a row.
  const loose = groups.filter((g) => g.lessons.length === 0 && g.quick.length === 1);
  if (loose.length < 2) return groups;
  const rest = groups.filter((g) => !loose.includes(g));
  const quick = loose.flatMap((g) => g.quick).sort(newest);
  return [...rest, { key: QUICK_GROUP, name: "Quick looks", lessons: [], quick, updatedAt: quick[0]!.updatedAt }];
}

function toGroup(lessons: LessonSummary[]): LessonGroup {
  const topic = lessons.find((l) => l.topic)?.topic;
  const shortest = [...lessons].sort((a, b) => a.title.length - b.title.length)[0]!;
  const oldest = [...lessons].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]!;
  return {
    key: topic ? `topic:${topicKey(topic)}` : `lesson:${oldest.id}`,
    name: topic ?? shortest.title,
    lessons: lessons.filter((l) => !l.quick),
    quick: lessons.filter((l) => l.quick),
    updatedAt: lessons[0]!.updatedAt,
  };
}

/** Every lesson in a group, rows first then quick looks. */
export const lessonsIn = (g: LessonGroup): LessonSummary[] => [...g.lessons, ...g.quick];

/**
 * The latest lesson on the same subject as a new one, opened within `days`:
 * an agent told about it can add a chapter there instead of starting over.
 */
export function recentOnTopic(all: readonly LessonSummary[], lesson: { id: string; title: string; topic?: string }, { now = new Date(), days = 7 } = {}): LessonSummary | undefined {
  const others = all.filter((l) => l.id !== lesson.id && !l.figures);
  const probe: LessonSummary = { id: lesson.id, title: lesson.title, ...(lesson.topic ? { topic: lesson.topic } : {}), createdAt: now.toISOString(), updatedAt: now.toISOString(), steps: 1, written: 1, done: 0, tasks: 0, at: 1, finished: false, quick: false, chapters: [], outline: [] };
  const group = groupLessons([...others, probe]).find((g) => lessonsIn(g).some((l) => l.id === lesson.id));
  const since = now.getTime() - days * 86_400_000;
  const candidates = (group && group.key !== QUICK_GROUP ? lessonsIn(group) : []).filter((l) => l.id !== lesson.id && Date.parse(l.updatedAt) >= since);
  // A lesson they worked through beats a quick look; then the most recent.
  return candidates.sort((a, b) => Number(a.quick) - Number(b.quick) || newest(a, b))[0];
}
