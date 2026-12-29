<script lang="ts">
  import { createRuntime, WorkspaceView } from "@explore/workspace";
  import { browserApi } from "../hosts/browser-api.ts";
  import { createHost } from "../hosts/host.ts";
  import { kits } from "../kits.ts";
  import DevPanel from "./DevPanel.svelte";
  import { liveTheme } from "./theme.svelte.ts";

  /** Browser-only harness: the real renderer and kits, driven by a script. */
  const runtime = createRuntime({ kits, host: createHost(browserApi, { thumbnails: false }) });
  // Scripted screenshots drive the demo from here.
  if (import.meta.env.DEV) Object.assign(window, { exa: runtime });
  const theme = liveTheme();
</script>

<WorkspaceView {runtime} theme={theme.value} />
<DevPanel {runtime} hidden={new URLSearchParams(location.search).has("embed")} />
