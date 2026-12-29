/** Space and the arrows, unless the learner is typing or using something else in the window. */
export function keyed(e: KeyboardEvent, root: HTMLElement): "on" | "back" | undefined {
  if (e.metaKey || e.ctrlKey || e.altKey) return undefined;
  const at = e.target instanceof HTMLElement ? e.target : null;
  if (at && at !== document.body && !root.contains(at) && at.closest("input, textarea, select, button, a, [contenteditable], [role=slider], [role=radio]")) return undefined;
  if (at?.closest(".prefs") || !root.checkVisibility() || root.closest("[inert], [aria-hidden=true]")) return undefined;
  return e.key === " " || e.key === "ArrowRight" ? "on" : e.key === "ArrowLeft" ? "back" : undefined;
}
