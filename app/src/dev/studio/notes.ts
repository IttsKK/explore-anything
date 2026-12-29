import type { Fix, Note, Where } from "./api.ts";

/** Where a note's fix belongs: what it says, or else where it was written. */
export function fixOf(note: Note): Fix {
  if (note.fix) return note.fix;
  const { tab, item } = note.where;
  if (tab === "components" && item) return { layer: "component", item };
  if (tab === "lessons" && item) return { layer: "lesson", item };
  return { layer: "kit" };
}

const RANK = { shared: 0, kit: 1, component: 2, lesson: 3 };

export interface Group {
  key: string;
  fix: Fix;
  notes: Note[];
}

/** Notes by where their fix belongs: Explore Anything, the kit, each component, each lesson; in that order. */
export function groupNotes(notes: Note[]): Group[] {
  const groups = new Map<string, Group>();
  for (const note of notes) {
    const fix = fixOf(note);
    const key = `${fix.layer}:${fix.item ?? ""}`;
    if (!groups.has(key)) groups.set(key, { key, fix, notes: [] });
    groups.get(key)!.notes.push(note);
  }
  return [...groups.values()].sort((a, b) => RANK[a.fix.layer] - RANK[b.fix.layer] || (a.fix.item ?? "").localeCompare(b.fix.item ?? ""));
}

/** A group's heading: "Explore Anything", "camera kit", "photo", "exposure-triangle". */
export function heading(fix: Fix, kit: string): string {
  if (fix.layer === "shared") return "Explore Anything (shared)";
  if (fix.layer === "kit") return `${kit} kit`;
  const item = fix.item ?? "";
  return fix.layer === "component" ? item.replace(`${kit}.`, "") : item.replace(new RegExp(`^(proto|fresh)-${kit}-`), "");
}

/** What's on screen in the preview: a component, or a lesson at a step. */
export interface Place {
  tab: Where["tab"];
  item?: string;
  step?: number;
  size?: string;
}

/** Written about what's on screen now: the same component, or the same lesson step. */
export function isHere(note: Note, at: Place): boolean {
  const w = note.where;
  if (w.tab !== at.tab || !at.item || w.item !== at.item) return false;
  if (at.tab === "lessons") return w.step === at.step;
  return at.tab === "components";
}
