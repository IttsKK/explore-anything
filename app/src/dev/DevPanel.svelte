<script lang="ts">
  import type { Response } from "@explore/protocol";
  import type { WorkspaceRuntime } from "@explore/workspace";
  import { onMount } from "svelte";
  import { lessons, script } from "./script.ts";

  /**
   * Plays an example lesson as an AI would send it.
   * ?view=demo&lesson=shortage   pick a lesson      &auto=1   play it on load
   * &pace=ms                     time between calls (as if the AI were writing)
   */
  let { runtime, hidden = false }: { runtime: WorkspaceRuntime; hidden?: boolean } = $props();
  const params = new URLSearchParams(location.search);
  const lesson = lessons[params.get("lesson") ?? "supply-and-demand"] ?? lessons["supply-and-demand"]!;
  const steps = script(lesson);
  const pace = Number(params.get("pace") ?? 1100);

  let results: (Response | undefined)[] = $state(steps.map(() => undefined));
  let activity = $state("");
  let open = $state(params.get("panel") !== "0");
  let running = $state(false);
  // Why a request was refused, in the words the AI would get: the message and each issue.
  const reason = (r: Response | undefined) => (r && !r.ok ? [r.error.message, ...(r.error.issues ?? [])] : []);
  const warningsOf = (r: Response | undefined) => (r?.ok ? ((r.result as { warnings?: string[] }).warnings ?? []) : []);
  const failed = $derived(results.flatMap((r, i) => (r && !r.ok ? [{ label: steps[i]!.label, lines: reason(r) }] : [])));
  let dismissed = $state(false);

  async function run(i: number) {
    const res = await runtime.handle(steps[i]!.request(runtime.workspace.id));
    results[i] = res;
    if (!res.ok) console.warn("[exa demo]", steps[i]!.label, res.error);
  }

  async function runAll() {
    running = true;
    for (let i = 0; i < steps.length; i++) {
      if (results[i]?.ok) continue;
      await run(i);
      if (pace) await new Promise((r) => setTimeout(r, pace));
    }
    running = false;
  }

  async function read() {
    const res = await runtime.handle({ op: "read_activity", workspace: runtime.workspace.id });
    activity = JSON.stringify(res, null, 2);
  }

  onMount(() => {
    if (params.get("auto")) void runAll();
  });
</script>

<aside class:open {hidden}>
  <button class="toggle" onclick={() => (open = !open)}>{open ? "Hide" : "Demo"}</button>
  {#if open}
    <ol>
      {#each steps as step, i (i)}
        {@const r = results[i]}
        <li>
          <button onclick={() => run(i)}>Run</button>
          <span class="label">{step.label}</span>
          {#if r}<span class={r.ok ? "ok" : "err"} title={JSON.stringify(r.ok ? r.result : r.error, null, 2)}>{r.ok ? (warningsOf(r).length ? `ok, ${warningsOf(r).length} warning${warningsOf(r).length > 1 ? "s" : ""}` : "ok") : r.error.code}</span>{/if}
        </li>
        {#each [...reason(r), ...warningsOf(r)] as line, k (k)}<li class="why" class:err={!r?.ok}>{line}</li>{/each}
      {/each}
    </ol>
    <div class="actions">
      <button disabled={running} onclick={runAll}>Run all</button>
      <button onclick={read}>Read activity</button>
    </div>
    {#if activity}<pre>{activity}</pre>{/if}
  {/if}
</aside>

<!-- Embedded (the studio's Lessons tab), the panel is hidden: a refused step would leave the lesson
     stuck at "Building your lesson" with no word why, so say it here. -->
{#if hidden && failed.length && !dismissed}
  <div class="refused" role="alert">
    <button class="toggle" onclick={() => (dismissed = true)} aria-label="Dismiss">×</button>
    {#each failed as f (f.label)}
      <p><b>{f.label}</b> was refused:</p>
      <ul>{#each f.lines as line, k (k)}<li>{line}</li>{/each}</ul>
    {/each}
  </div>
{/if}

<style>
  aside {
    position: fixed; right: 8px; top: 6px; z-index: 50; max-width: 360px; max-height: 70vh; overflow: auto;
    font: 12px/1.4 ui-monospace, monospace; background: #111; color: #ddd; border: 1px solid #333; border-radius: 8px; padding: 8px;
  }
  button { font: inherit; background: #222; color: #ddd; border: 1px solid #444; border-radius: 4px; padding: 2px 6px; cursor: pointer; }
  button:disabled { opacity: 0.5; }
  aside:not(.open) { padding: 0; border: 0; background: none; opacity: 0.5; }
  aside:not(.open):hover { opacity: 1; }
  .toggle { float: right; }
  ol { margin: 26px 0 8px; padding: 0; list-style: none; display: grid; gap: 6px; }
  li { display: flex; gap: 6px; align-items: baseline; }
  .label { flex: 1; }
  .ok { color: #8fbf8a; }
  .err { color: #e0714f; cursor: help; }
  .actions { display: flex; gap: 6px; }
  .why { display: block; margin: -2px 0 2px 44px; color: #b9b38a; white-space: normal; }
  .why.err { color: #e0714f; }
  .refused {
    position: fixed; left: 12px; right: 12px; bottom: 12px; z-index: 50; max-height: 45vh; overflow: auto;
    font: 12px/1.45 ui-monospace, monospace; background: #111; color: #ddd; border: 1px solid #e0714f; border-radius: 8px; padding: 8px 10px;
  }
  .refused p { margin: 0 0 4px; }
  .refused ul { margin: 0 0 8px; padding-left: 18px; color: #e0714f; }
  pre { white-space: pre-wrap; max-height: 240px; overflow: auto; background: #000; padding: 6px; }
</style>
