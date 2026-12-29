import "@explore/kit-core/theme.css";
import "./app.css";
import { mount } from "svelte";
import { loadKits } from "./kits.ts";
import { isTauri, readLaunch } from "./lib/launch.ts";

const launch = readLaunch();
await loadKits();
const target = document.getElementById("app")!;
// Embedded in the studio, the window fills its frame: no backdrop.
const embedded = new URLSearchParams(location.search).has("embed");
if (!isTauri() && !embedded) document.documentElement.classList.add("browser");

// The demo, gallery and studio read every lesson in the repo, trial runs included: development only,
// so a release never carries them (import.meta.env.DEV is false there, and the imports go with it).
const view = import.meta.env.DEV || launch.view === "home" ? launch.view : "workspace";
switch (view) {
  case "demo": {
    if (!import.meta.env.DEV) break;
    const { default: Demo } = await import("./dev/Demo.svelte");
    mount(Demo, { target });
    break;
  }
  case "studio": {
    if (!import.meta.env.DEV) break;
    const { default: Studio } = await import("./dev/studio/Studio.svelte");
    mount(Studio, { target });
    break;
  }
  case "home": {
    const [{ default: Home }, { HomeState }, { getApi }, { theme }] = await Promise.all([import("./home/Home.svelte"), import("./home/home.svelte.ts"), import("./lib/api.ts"), import("./lib/launch.ts")]);
    // Dev: ?fixture=empty|one|many|long shows made-up lessons instead of saved ones.
    const fixture = import.meta.env.DEV ? new URLSearchParams(location.search).get("fixture") : null;
    const api = fixture ? (await import("./home/fixtures.ts")).fixtureApi(fixture) : getApi();
    const home = new HomeState(api);
    mount(Home, { target, props: { home, api, theme: theme() } });
    break;
  }
  case "gallery": {
    if (!import.meta.env.DEV) break;
    const { default: Gallery } = await import("./dev/Gallery.svelte");
    mount(Gallery, { target });
    break;
  }
  default: {
    const { default: WorkspaceWindow } = await import("./views/WorkspaceWindow.svelte");
    mount(WorkspaceWindow, { target, props: { launch } });
  }
}
