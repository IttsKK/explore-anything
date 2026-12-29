import { fromDocument, groupLessons, summarizeAll } from "@explore/engine";
import { Settings, type LessonSummary } from "@explore/protocol";
import type { Api, Theme } from "../lib/api.ts";
import { loadSettings } from "../lib/settings.ts";
import { copyLink } from "../lib/share.ts";
import { copyPrompt } from "./copy.ts";
import { sectionsOf, type Section } from "./sections.ts";
import { ThumbCache, type Pictures } from "./thumbs.ts";

/** A question home asks before doing something that can't be undone. */
export interface Ask {
  title: string;
  body: string;
  confirm: string;
  danger?: boolean;
  run: () => Promise<void>;
}

/** A lesson's menu, open beside the button that opened it. */
export interface Menu {
  lesson: LessonSummary;
  anchor: HTMLElement;
}

/** Home's state: the learner's lessons, their thumbnails, and their settings. */
export class HomeState {
  lessons: LessonSummary[] = $state.raw([]);
  loaded = $state(false);
  readonly layout: { sections: Section[]; quick: LessonSummary[] } = $derived(sectionsOf(groupLessons(this.lessons)));
  /** Pictures by lesson id, one per theme; a lesson without any shows a plain tile. */
  thumbs: Record<string, Pictures> = $state.raw({});
  /** The theme home is drawn in (Home keeps it current), to pick each lesson's picture. */
  theme: Theme = $state("light");
  settings: Settings = $state(Settings.parse({}));
  view: "lessons" | "settings" = $state("lessons");
  ask: Ask | undefined = $state();
  menu: Menu | undefined = $state();
  /** A short line at the bottom, e.g. after copying; read out by screen readers. */
  toast: string | undefined = $state();
  /** Counts toasts, so the same line twice still shows (and is announced) again. */
  toastId = $state(0);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly cache: ThumbCache;

  constructor(private readonly api: Api) {
    this.cache = new ThumbCache(api);
  }

  async refresh(): Promise<void> {
    const [docs, thumbs] = await Promise.all([this.api.listWorkspaces().catch(() => []), this.cache.refresh()]);
    this.lessons = summarizeAll(docs);
    this.thumbs = thumbs;
    this.loaded = true;
  }

  async start(): Promise<void> {
    this.settings = await loadSettings(this.api);
    await this.refresh();
  }

  open(id: string): void {
    void this.api.openLesson(id).catch(() => this.say("Couldn't open that lesson."));
  }

  async copyPrompt(lesson: LessonSummary): Promise<void> {
    this.say(await copyPrompt(lesson));
  }

  /** Copies a link that opens the lesson in any browser. Its answers and progress stay here. */
  async copyLink(lesson: LessonSummary): Promise<void> {
    const doc = this.api.loadWorkspace(lesson.id).then((d) => fromDocument(d));
    this.say((await copyLink(doc)) ? "Link copied. It opens in any browser" : "Couldn't make a link to that lesson.");
  }

  /** A thumbnail that wouldn't draw: the other theme's, or the plain tile, instead. */
  thumbBroken(id: string, theme: Theme): void {
    this.cache.broken(id, theme);
    const { [theme]: _gone, ...rest } = this.thumbs[id] ?? {};
    this.thumbs = { ...this.thumbs, [id]: rest };
  }

  say(text: string): void {
    clearTimeout(this.toastTimer);
    this.toast = text;
    this.toastId++;
    this.toastTimer = setTimeout(() => (this.toast = undefined), 3600);
  }

  confirmDelete(lesson: LessonSummary): void {
    this.ask = {
      title: `Delete “${lesson.title}”?`,
      body: "It's removed from this computer. This can't be undone.",
      confirm: "Delete",
      danger: true,
      run: () => this.remove([lesson.id]),
    };
  }

  confirmDeleteQuick(quick: readonly LessonSummary[]): void {
    this.ask = {
      title: `Delete ${quick.length} quick look${quick.length === 1 ? "" : "s"}?`,
      body: `${quick.length === 1 ? "It's" : "They're"} removed from this computer. This can't be undone.`,
      confirm: "Delete",
      danger: true,
      run: () => this.remove(quick.map((l) => l.id)),
    };
  }

  async saveSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...patch };
    await this.api.saveSettings(this.settings).catch(() => this.say("Couldn't save that setting."));
  }

  private async remove(ids: readonly string[]): Promise<void> {
    await Promise.all(ids.map((id) => this.api.deleteWorkspace(id))).catch(() => this.say("Couldn't delete everything."));
    await this.refresh();
  }
}
