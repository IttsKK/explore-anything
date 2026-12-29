import { SHARDS, type IconStrokes } from "../icons/shards.ts";

/**
 * Icon drawings, loaded a first letter's worth at a time and only when a picture uses one.
 * `iconStrokes(name)` is undefined until its chunk has loaded, then the view redraws
 * (the store is reactive), so an icon simply appears once it's there. Offline: the chunks
 * ship with the app.
 */
const loaded = $state<Record<string, IconStrokes>>({});
const asked = new Set<string>();

export function iconStrokes(name: string): IconStrokes | undefined {
  const got = loaded[name];
  if (got !== undefined) return got;
  const letter = name[0] ?? "";
  if (!asked.has(letter) && SHARDS[letter]) {
    asked.add(letter);
    void SHARDS[letter]!().then((m) => Object.assign(loaded, m.default as Record<string, IconStrokes>)).catch(() => asked.delete(letter));
  }
  return undefined;
}
