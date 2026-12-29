<script lang="ts">
  import { tick } from "svelte";
  import { FRESH_DONE, MODELS, modelName, readFresh, startFresh, stopFresh, type FreshRun } from "./api.ts";

  /**
   * Ask as a learner: a fresh agent, with nothing but Explore Anything, answers the question in a live
   * window in the preview, and its lesson is saved for review as fresh-<kit>-<slug>.
   */
  let {
    kit,
    run = $bindable(),
    asking = $bindable(false),
    onstart,
  }: { kit: string; run?: FreshRun | null; asking?: boolean; onstart: (name: string) => void } = $props();

  let question = $state("");
  let model = $state(MODELS[0].id);
  let without = $state(false);
  let error = $state("");
  let showLog = $state(false);
  let logBox = $state<HTMLPreElement>();

  const mine = $derived(run?.kit === kit ? run : undefined);
  const busy = $derived(!!mine && !FRESH_DONE.includes(mine.state));
  const STATE: Record<FreshRun["state"], string> = {
    starting: "Starting a fresh agent…",
    waiting: "Opening the window…",
    // The window answers the agent, so switching away mid-lesson leaves it waiting.
    writing: "Writing the lesson (keep it open here)…",
    saved: "Saved for review",
    "no-lesson": "The agent answered in chat, without a lesson",
    failed: "Didn't finish",
  };

  // Follow the run closely while it's going, and pick up one already going after a reload.
  $effect(() => {
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      run = await readFresh();
      if (showLog) {
        await tick();
        logBox?.scrollTo({ top: logBox.scrollHeight });
      }
      setTimeout(poll, run && !FRESH_DONE.includes(run.state) ? 1200 : 6000);
    };
    void poll();
    return () => (stopped = true);
  });

  async function start(e: SubmitEvent) {
    e.preventDefault();
    error = "";
    try {
      run = await startFresh(kit, question, model, without);
      asking = false;
      question = "";
      onstart(run.name);
    } catch (err) {
      error = (err as Error).message;
    }
  }
</script>

{#if asking}
  <form class="ask" onsubmit={start}>
    <!-- svelte-ignore a11y_autofocus -->
    <input bind:value={question} placeholder="What would a learner ask? e.g. Why do fast shutter speeds freeze motion?" maxlength="600" autofocus aria-label="Learner question" />
    <select bind:value={model} aria-label="Model">
      {#each MODELS as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
    </select>
    <label class="without" title="The agent gets every kit but this one: what it reaches for shows what this kit should do">
      <input type="checkbox" bind:checked={without} /> Without {kit}
    </label>
    <button class="go" disabled={!question.trim()}>Start</button>
    <button type="button" class="plain" onclick={() => (asking = false)}>Cancel</button>
  </form>
  {#if error}<p class="error">{error}</p>{/if}
{:else if mine}
  <div class="status" class:busy>
    <span class="dot"></span>
    <span class="what">{STATE[mine.state]}{mine.error ? `: ${mine.error}` : ""}</span>
    <span class="model" title="The model the agent reported">{modelName(mine)}</span>
    <span class="q" title={mine.question}>“{mine.question}”{mine.without ? ` (without ${mine.kit})` : ""}</span>
    <span class="grow"></span>
    <button class="plain" onclick={() => (showLog = !showLog)}>{showLog ? "Hide log" : "Log"}</button>
    {#if busy}<button class="plain" onclick={async () => (run = await stopFresh())}>Stop</button>{/if}
    {#if !busy}<button class="plain" onclick={() => (asking = true)}>Ask another</button>{/if}
  </div>
  {#if showLog}<pre bind:this={logBox}>{mine.log.join("\n") || "…"}</pre>{/if}
{/if}

<style>
  .ask, .status { display: flex; align-items: center; gap: 8px; }
  .without { display: flex; align-items: center; gap: 5px; font-size: 13px; color: var(--exa-muted); white-space: nowrap; cursor: pointer; }
  .without input { flex: none; accent-color: var(--exa-accent); }
  input:not([type]) { flex: 1; min-width: 0; padding: 7px 10px; border: 1px solid var(--exa-rule); border-radius: 8px; background: var(--exa-surface); color: var(--exa-text); font: inherit; font-size: 13px; }
  input:not([type]):focus { outline: 2px solid var(--exa-accent-soft); border-color: var(--exa-accent); }
  select { padding: 6px 8px; border: 0; border-radius: 8px; background: var(--exa-stock); color: var(--exa-text); font: inherit; font-size: 13px; }
  .go { padding: 6px 14px; border: 0; border-radius: 8px; background: var(--exa-accent); color: var(--exa-surface); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .go:disabled { opacity: 0.45; cursor: default; }
  .plain { padding: 5px 10px; border: 0; border-radius: 8px; background: none; color: var(--exa-accent); font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
  .plain:hover { background: var(--exa-accent-soft); }
  .status { padding: 6px 6px 6px 12px; border-radius: 10px; background: var(--exa-stock); font-size: 13px; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--exa-muted); flex: none; }
  .busy .dot { background: var(--exa-accent); animation: pulse 1.2s ease-in-out infinite; }
  .what { font-weight: 600; white-space: nowrap; }
  .model { flex: none; font-size: 12px; color: var(--exa-muted); }
  .q { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--exa-muted); }
  .grow { flex: 1; }
  pre { margin: 0; max-height: 170px; overflow: auto; padding: 10px 12px; border-radius: 10px; background: var(--exa-stock); font-size: 11.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; color: var(--exa-muted); }
  .error { margin: 0; font-size: 12.5px; color: var(--exa-warn); }
  @keyframes pulse { 50% { opacity: 0.35; } }
</style>
