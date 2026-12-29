<script lang="ts">
  import { createRuntime, WorkspaceView } from "@explore/workspace";
  import { onMount } from "svelte";
  import { browserApi } from "../hosts/browser-api.ts";
  import { createHost } from "../hosts/host.ts";
  import { kits } from "../kits.ts";
  import { liveTheme } from "./theme.svelte.ts";

  /**
   * Every component's example, drawn by the real renderer. For checking kits by eye:
   * ?view=gallery&kit=math   one kit        ?view=gallery&kind=math.plot   one component
   * &state={...}             override state (with kind)       &theme=light|dark
   * &display={...}           override display options (with kind)
   */
  const params = new URLSearchParams(location.search);
  const kitId = params.get("kit");
  const kind = params.get("kind");
  const theme = liveTheme();
  const runtime = createRuntime({ kits, host: { ...createHost(browserApi, { thumbnails: false }), save: () => {} } });
  let error = $state("");
  // kit-check drives the gallery from here (scripts/lib/fields.mjs).
  if (import.meta.env.DEV) Object.assign(window, { exa: runtime });

  const components = kits.flatMap((k) =>
    k.manifest.components.map((c) => ({ kind: `${k.manifest.id}.${c.type}`, kit: k.manifest.id, spec: c })),
  ).filter((c) => (kind ? c.kind === kind : !kitId || c.kit === kitId));

  onMount(async () => {
    const title = kind ?? (kitId ? `${kitId} kit` : "All kits");
    const opened = await runtime.handle({ op: "open_workspace", title, plan: [title] });
    if (!opened.ok) return void (error = opened.error.message);
    const override = params.get("state");
    const items = components.map((c, i) => ({
      id: `c${i}`,
      kind: c.kind,
      region: { col: 1, cols: Math.max(c.spec.size.cols, 2) },
      state: kind && override ? JSON.parse(override) : (c.spec.example as Record<string, unknown>),
      display: kind && params.get("display") ? JSON.parse(params.get("display")!) : {},
    }));
    const content = { text: "Every component's example, as the AI would add it.", changes: [{ do: "add", items }] };
    const res = await runtime.handle({ op: "write_step", workspace: runtime.workspace.id, step: "s1", content });
    if (!res.ok) error = `${res.error.message}\n${(res.error.issues ?? []).join("\n")}`;
  });
</script>

<WorkspaceView {runtime} theme={theme.value} />
{#if error}<pre class="error">{error}</pre>{/if}

<style>
  .error { position: fixed; bottom: 12px; left: 12px; right: 12px; margin: 0; padding: 10px; background: #3a1d17; color: #f3c9bd; font-size: 12px; white-space: pre-wrap; border-radius: 6px; }
</style>
