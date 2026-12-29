import { DOCUMENT_FORMAT, DOCUMENT_VERSION, type ActivityEvent, type LessonStep, type Settings, type Workspace, type WorkspaceDocument } from "@explore/protocol";
import { devThumbs } from "../hosts/browser-api.ts";
import type { Api } from "../lib/api.ts";

/**
 * Dev only: home with made-up lessons, so every state can be looked at (and
 * screenshotted) without an agent: ?view=home&fixture=empty|one|many|long|quick.
 * Thumbnails come from the dev store (localStorage "exa:dev:thumbs"), by fixture id:
 * a script can put real ones there.
 */
interface Shape {
  title: string;
  topic?: string;
  /** Opened this many days ago. */
  days: number;
  /** Minutes the learner spent; 0: never started. */
  minutes?: number;
  steps?: number;
  /** Step they're on (1-based). */
  at?: number;
  finished?: boolean;
  figures?: boolean;
  chapters?: string[];
  id?: string;
}

const NOW = Date.now();
let n = 0;

function doc(s: Shape): WorkspaceDocument {
  const id = s.id ?? `ws-fixture-${++n}`;
  const opened = NOW - s.days * 86_400_000;
  const count = s.steps ?? 4;
  const chapters = (s.chapters ?? [s.title]).map((title, i) => ({ id: `c${i + 1}`, title }));
  const plan = Array.from({ length: count }, (_, i) => ({ id: `s${i + 1}`, title: `Step ${i + 1}`, chapter: chapters[Math.min(chapters.length - 1, Math.floor((i * chapters.length) / count))]!.id }));
  const steps: Record<string, LessonStep> = Object.fromEntries(plan.map((p) => [p.id, { id: p.id, title: p.title, text: "…", notes: [], controls: [], readouts: [], changes: [], revision: 0 }]));
  const at = (iso: number, kind: ActivityEvent["kind"], target: string, seq: number): ActivityEvent => ({ seq, at: new Date(iso).toISOString(), kind, target, summary: "" });
  const activity: ActivityEvent[] = [];
  if (s.minutes) activity.push(at(opened + 20_000, "moved", "s1", 1), at(opened + s.minutes * 60_000, "moved", `s${s.at ?? 1}`, 2));
  if (s.finished) activity.push(at(opened + (s.minutes ?? 10) * 60_000 + 1000, "finished", chapters.at(-1)!.id, 3));
  const last = activity.at(-1)?.at ?? new Date(opened).toISOString();
  const workspace: Workspace = {
    id,
    title: s.title,
    ...(s.topic ? { topic: s.topic } : {}),
    ...(s.figures ? { figures: true } : {}),
    createdAt: new Date(opened).toISOString(),
    updatedAt: last,
    plan,
    chapters,
    steps,
    at: `s${s.finished ? count : (s.at ?? 1)}`,
    tasks: {},
    activity,
    readCursor: 0,
    lastSeen: {},
  };
  return { format: DOCUMENT_FORMAT, version: DOCUMENT_VERSION, kits: {}, workspace };
}

const SETS: Record<string, () => Shape[]> = {
  empty: () => [],
  one: () => [{ id: "ws-fx-supply", title: "Supply and demand", topic: "Supply and demand", days: 0, minutes: 14, steps: 6, at: 3 }],
  many: () => [
    { id: "ws-fx-shortage", title: "Shortages and surpluses", topic: "Supply and demand", days: 0, minutes: 22, steps: 8, at: 5 },
    { id: "ws-fx-supply", title: "Supply and demand graphs", days: 1, minutes: 18, steps: 4, finished: true },
    { title: "Price elasticity", topic: "Supply and demand", days: 2, minutes: 9, steps: 6, at: 2 },
    { title: "Why prices rise in a shortage", topic: "Supply and demand", days: 0, minutes: 1, steps: 1 },
    { title: "Equilibrium price", topic: "Supply and demand", days: 3, steps: 3 },
    { id: "ws-fx-fridge", title: "How a fridge keeps things cold", days: 1, minutes: 6, steps: 4, figures: true },
    { id: "ws-fx-handshakes", title: "Handshake counting", days: 4, minutes: 12, steps: 3, finished: true },
    { id: "ws-fx-blur", title: "Why a wide aperture blurs the background", topic: "Photography", days: 4, minutes: 9, steps: 5, at: 3 },
    { id: "ws-fx-falling", title: "Falling and air resistance", days: 5, minutes: 14, steps: 6, at: 4 },
    { title: "Binary search trees", days: 5, minutes: 25, steps: 7, at: 6 },
    { title: "Balancing binary search trees", days: 2, minutes: 8, steps: 5, at: 2 },
    { id: "ws-fx-area", title: "Area under a curve", topic: "Integrals", days: 6, minutes: 30, steps: 9, at: 7, chapters: ["Rectangles under a curve", "More, thinner rectangles", "The exact area"] },
    { title: "What an integral adds up", topic: "Integrals", days: 9, minutes: 10 },
    { id: "ws-fx-heart", title: "How the heart pumps", days: 8, minutes: 10, steps: 5, at: 5 },
    { title: "Why is the sky blue", days: 1, steps: 1 },
    { title: "Tides", days: 3, minutes: 1, steps: 2 },
  ],
  // Nothing but quick looks: they show open, not folded away.
  quick: () => [
    { title: "Why is the sky blue", days: 0, steps: 1 },
    { title: "Tides", days: 1, minutes: 1, steps: 2 },
  ],
  long: () => [
    { id: "ws-fx-long", title: "Why the return temperature of a condensing boiler stays high", topic: "Heating systems and condensing boilers in older houses", days: 0, minutes: 16, steps: 12, at: 11 },
    { title: "Flow temperature, weather compensation and radiator sizing", topic: "Heating systems and condensing boilers in older houses", days: 1, minutes: 30, steps: 8, finished: true, chapters: ["Flow temperature", "Weather compensation", "Radiator sizing and output at low temperatures"] },
    { title: "A very long lesson title that keeps going well past the width of a narrow window", days: 2, minutes: 5, steps: 3, at: 2 },
  ],
};

/** A fixture set as the app API: kept in memory, so deleting works until reload. */
export function fixtureApi(name: string): Api {
  const docs = new Map((SETS[name] ?? SETS.many!)().map(doc).map((d) => [d.workspace.id, d]));
  let settings: Partial<Settings> = {};
  return {
    loadWorkspace: async (id) => docs.get(id),
    saveWorkspace: async (d) => void docs.set(d.workspace.id, d),
    listWorkspaces: async () => [...docs.values()],
    deleteWorkspace: async (id) => void docs.delete(id),
    saveThumbnail: async () => {},
    keepRecording: async () => "",
    loadThumbnail: (id, theme) => devThumbs.load(id, theme),
    listThumbnails: async () => (await devThumbs.list()).filter((t) => docs.has(t.id)),
    loadSettings: async () => settings,
    saveSettings: async (s) => void (settings = s),
    openLesson: async (id) => console.info("[exa] fixture: would open", id),
    goHome: async () => {},
    homeReady: async () => {},
  };
}
