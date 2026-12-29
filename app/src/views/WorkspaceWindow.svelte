<script lang="ts">
  import { fromDocument } from "@explore/engine";
  import { createRuntime, WorkspaceView } from "@explore/workspace";
  import { onMount, untrack } from "svelte";
  import { createHost } from "../hosts/host.ts";
  import { connectHub } from "../hosts/hub.ts";
  import { connectWeb } from "../hosts/web.ts";
  import { bindWorkspace, serveRequests } from "../hosts/requests.ts";
  import { kits } from "../kits.ts";
  import { getApi } from "../lib/api.ts";
  import { loadSettings } from "../lib/settings.ts";
  import { isTauri, theme, type Launch } from "../lib/launch.ts";

  let { launch }: { launch: Launch } = $props();

  const api = getApi();
  // Launch parameters are fixed for the life of the window.
  const hubUrl = untrack(() => launch.hub);
  const tab = untrack(() => launch.web);
  const hub = hubUrl && !isTauri() ? connectHub(hubUrl) : undefined;
  // The way back to home: in the app, and in a plain dev tab (not the studio's frames or a hub page).
  const embedded = new URLSearchParams(location.search).has("embed");
  const host = createHost(api, { home: isTauri() || !!tab || (import.meta.env.DEV && !hub && !embedded) });
  // The learner's theme setting; ?theme= (dev) wins.
  let look = $state(theme());
  const runtime = createRuntime({ kits, host: hub ? { ...host, save: hub.save } : host });
  // The review studio reads the step on screen from a dev-hub page, as it does from a demo.
  if (import.meta.env.DEV && hub) Object.assign(window, { exa: runtime });

  const web = tab ? connectWeb(tab, runtime) : undefined;

  // Keep the app's routing in step when this window switches workspace.
  $effect(() => {
    const id = runtime.workspace.id;
    if (isTauri()) void bindWorkspace(id);
    // A tab that has yet to show a lesson holds an empty one, which isn't saved.
    else if (runtime.workspace.plan.length) web?.bind(id);
  });

  onMount(() => {
    const cleanups: (() => void)[] = [];
    void (async () => {
      if (look === "system") look = (await loadSettings(api)).theme;
      if (launch.workspace) {
        const doc = await api.loadWorkspace(launch.workspace);
        if (doc) runtime.load(fromDocument(doc));
      }
      if (isTauri()) cleanups.push(await serveRequests(runtime));
      else if (hub) cleanups.push(hub.serve(runtime));
      else if (web) {
        web.start();
        cleanups.push(() => web.stop());
      }
    })();
    return () => cleanups.forEach((c) => c());
  });
</script>

<svelte:head>{#if tab}<title>{runtime.workspace.title || "Explore Anything"}</title>{/if}</svelte:head>

<WorkspaceView {runtime} theme={look} />
