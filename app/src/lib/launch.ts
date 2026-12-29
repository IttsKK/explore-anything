/** Which view this window shows. Tauri injects it; the browser uses the URL. */
export interface Launch {
  view: "workspace" | "home" | "demo" | "gallery" | "studio";
  session?: string;
  workspace?: string;
  /** In a browser, served by Explore Anything: this tab's window id (hosts/web.ts). */
  web?: string;
  /** Dev only: a dev-hub WebSocket URL to serve requests from. */
  hub?: string;
}

declare global {
  interface Window {
    __EXA_LAUNCH__?: { view?: string; session?: string | null; workspace?: string | null; web?: string };
  }
}

const VIEWS = new Set(["workspace", "home", "demo", "gallery", "studio"]);

export function readLaunch(): Launch {
  const injected = window.__EXA_LAUNCH__;
  const params = new URLSearchParams(location.search);
  const view = injected?.view ?? params.get("view") ?? "workspace";
  const session = injected?.session ?? params.get("session") ?? undefined;
  const workspace = injected?.workspace ?? params.get("workspace") ?? undefined;
  const hub = injected ? undefined : (params.get("hub") ?? undefined);
  const web = injected?.web;
  return {
    view: (VIEWS.has(view) ? view : "workspace") as Launch["view"],
    ...(session ? { session } : {}),
    ...(workspace ? { workspace } : {}),
    ...(web ? { web } : {}),
    ...(hub ? { hub } : {}),
  };
}

/** In a browser tab Explore Anything itself opened, as opposed to a dev server's. */
export const isServed = (): boolean => window.__EXA_LAUNCH__?.web !== undefined;

export const isTauri = (): boolean => "__TAURI_INTERNALS__" in window;

/** Dev views in a plain browser get a desktop-like backdrop so the window reads as a window. */
export const theme = (): "light" | "dark" | "system" => {
  const t = new URLSearchParams(location.search).get("theme");
  return t === "light" || t === "dark" ? t : "system";
};
