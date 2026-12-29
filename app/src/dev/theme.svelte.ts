import { theme } from "../lib/launch.ts";

type Theme = ReturnType<typeof theme>;

/**
 * A dev page's theme: ?theme= at first, then whatever the studio around it says. The studio
 * switches it with a message rather than a new URL, so a lesson keeps its place.
 */
export function liveTheme(): { readonly value: Theme } {
  let value = $state<Theme>(theme());
  if (typeof window !== "undefined" && window.parent !== window) {
    window.addEventListener("message", (e: MessageEvent) => {
      const m = e.data as { exa?: string; theme?: string };
      if (e.origin !== location.origin || e.source !== window.parent || m?.exa !== "theme") return;
      if (m.theme === "light" || m.theme === "dark") value = m.theme;
    });
  }
  return {
    get value() {
      return value;
    },
  };
}
