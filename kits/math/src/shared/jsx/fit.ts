import type JXG from "jsxgraph";

/**
 * A label too wide for its drawing, shortened to whole words and an ellipsis:
 * "Price per apple" → "Price per…". Only a last resort, when the label can't fit
 * anywhere (a very narrow window); otherwise the full text, unchanged.
 * `width` measures a text as it would be drawn, in pixels.
 */
export function shorten(full: string, room: number, width: (text: string) => number): string {
  if (width(full) <= room) return full;
  const words = full.trim().split(/\s+/);
  for (let n = words.length - 1; n >= 1; n--) {
    const text = `${words.slice(0, n).join(" ")}…`;
    if (width(text) <= room) return text;
  }
  // Not even one word fits: keep the first, it reads better than letters cut off.
  return words.length > 1 ? `${words[0]}…` : full;
}

export const textOf = (text: JXG.Text): string => (text.rendNode as HTMLElement | undefined)?.textContent ?? "";

/** Sets a label's size from how it's drawn now (JSXGraph's `size`, which placing reads). */
export function measure(text: JXG.Text): void {
  const node = text.rendNode as HTMLElement | undefined;
  const sized = text as unknown as { size?: [number, number]; updateSize(): void };
  if (node?.offsetWidth) sized.size = [node.offsetWidth, node.offsetHeight];
  else sized.updateSize();
}
