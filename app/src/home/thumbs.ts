import type { Theme, ThumbInfo } from "../lib/api.ts";

/** A lesson's pictures as image URLs, one per theme it has been seen in. */
export type Pictures = Partial<Record<Theme, string>>;

export interface ThumbSource {
  listThumbnails(): Promise<ThumbInfo[]>;
  loadThumbnail(id: string, theme: Theme): Promise<Blob | undefined>;
}

/**
 * Home's thumbnails as image URLs. Each refresh asks which there are and when
 * each was made, and fetches only those new or newer than the one shown (a
 * lesson window refreshed it); ones whose lesson is gone are let go. A lesson
 * without any has no entry: home draws a plain tile.
 */
export class ThumbCache {
  private shown = new Map<string, { id: string; theme: Theme; url: string; saved: number }>();

  constructor(
    private readonly source: ThumbSource,
    private readonly url: { create(b: Blob): string; revoke(u: string): void } = { create: (b) => URL.createObjectURL(b), revoke: (u) => URL.revokeObjectURL(u) },
  ) {}

  /** Brings the URLs up to date with what's saved; returns them by lesson id. */
  async refresh(): Promise<Record<string, Pictures>> {
    const saved = new Map((await this.source.listThumbnails().catch(() => [])).map((t) => [`${t.id} ${t.theme}`, t]));
    for (const [key, had] of this.shown) {
      if (saved.has(key)) continue;
      this.url.revoke(had.url);
      this.shown.delete(key);
    }
    const stale = [...saved].filter(([key, t]) => (this.shown.get(key)?.saved ?? -1) < t.saved);
    await Promise.all(
      stale.map(async ([key, t]) => {
        const image = await this.source.loadThumbnail(t.id, t.theme).catch(() => undefined);
        // Couldn't read it now: keep the one shown, if any (the next refresh tries again).
        if (!image?.size) return;
        const old = this.shown.get(key);
        if (old) this.url.revoke(old.url);
        this.shown.set(key, { id: t.id, theme: t.theme, url: this.url.create(image), saved: t.saved });
      }),
    );
    const out: Record<string, Pictures> = {};
    for (const t of this.shown.values()) if (t.url) (out[t.id] ??= {})[t.theme] = t.url;
    return out;
  }

  /** A thumbnail that wouldn't draw: forget it until a newer one is saved (keeping its time, so it isn't fetched again). */
  broken(id: string, theme: Theme): void {
    const had = this.shown.get(`${id} ${theme}`);
    if (!had) return;
    this.url.revoke(had.url);
    had.url = "";
  }
}

/** The picture to show in a theme: that theme's, else the other's (dimmed on a dark home, see Thumb). */
export function pictureFor(p: Pictures | undefined, theme: Theme): { src: string; theme: Theme } | undefined {
  const other: Theme = theme === "dark" ? "light" : "dark";
  if (p?.[theme]) return { src: p[theme], theme };
  if (p?.[other]) return { src: p[other], theme: other };
  return undefined;
}
