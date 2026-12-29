<script lang="ts">
  import { FRESH_DONE, MODELS, modelName, startFresh, stopFresh, type FreshRun } from "./api.ts";

  /**
   * Ask your own question: a fresh agent, with nothing but Explore Anything and the MCP server built from
   * this checkout, teaches it in a live window on the stage. The lesson is saved to the
   * library (under Fresh), filed with a kit's review lessons.
   */
  let {
    run = $bindable(),
    kits,
    onstart,
    onshow,
    showing,
  }: { run: FreshRun | null | undefined; kits: string[]; onstart: () => void; onshow: () => void; showing: boolean } = $props();

  const SUGGEST = ["Why do noise-cancelling headphones work?", "How does a heat pump move heat uphill?", "Why does a spinning top stay up?"];
  const STATE: Record<FreshRun["state"], string> = {
    starting: "Building the server",
    waiting: "Opening the window",
    writing: "Teaching live",
    saved: "Saved to the library",
    "no-lesson": "Answered without a lesson",
    failed: "Didn't finish",
  };

  let question = $state("");
  let model = $state<string>(MODELS[0].id);
  let kit = $state("sketch");
  let more = $state(false);
  let error = $state("");
  let sending = $state(false);
  const busy = $derived(!!run && !FRESH_DONE.includes(run.state));

  async function ask(e?: SubmitEvent) {
    e?.preventDefault();
    if (!question.trim() || sending) return;
    error = "";
    sending = true;
    try {
      run = await startFresh(kits.includes(kit) ? kit : (kits[0] ?? "sketch"), question, model);
      question = "";
      onstart();
    } catch (err) {
      error = (err as Error).message;
    } finally {
      sending = false;
    }
  }
</script>

<form class="ask" onsubmit={ask}>
  <label for="ask-q">Ask anything</label>
  <div class="field">
    <textarea
      id="ask-q"
      bind:value={question}
      rows="2"
      maxlength="600"
      placeholder="What do you want to understand?"
      onkeydown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), ask())}
    ></textarea>
    <button class="go" disabled={!question.trim() || sending || busy} title={busy ? "One question at a time: stop the current one first" : "A fresh agent teaches it live"}>
      {sending ? "Starting…" : "Ask"}
    </button>
  </div>
  {#if !question && !run}
    <div class="chips">
      {#each SUGGEST as s (s)}<button type="button" class="chip" onclick={() => (question = s)}>{s}</button>{/each}
    </div>
  {/if}
  <div class="meta">
    <span>Fresh agent · {MODELS.find((m) => m.id === model)?.label} · server from this checkout</span>
    <button type="button" class="link" aria-expanded={more} onclick={() => (more = !more)}>{more ? "Less" : "Options"}</button>
  </div>
  {#if more}
    <div class="opts">
      <label>Model
        <select bind:value={model}>{#each MODELS as m (m.id)}<option value={m.id}>{m.label}</option>{/each}</select>
      </label>
      <label title="Where the lesson is saved for review: kits/&lt;kit&gt;/review/lessons. The agent can use every kit.">File under
        <select bind:value={kit}>{#each kits as k (k)}<option value={k}>{k}</option>{/each}</select>
      </label>
    </div>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
</form>

{#if run}
  <div class="run" class:busy class:on={showing}>
    <span class="dot" aria-hidden="true"></span>
    <button class="what" onclick={onshow} title="Show it on the stage">
      <strong>{STATE[run.state]}</strong>
      <span class="q">“{run.question}”</span>
      <span class="small">{modelName(run)}{run.error ? ` · ${run.error}` : ""}</span>
    </button>
    {#if busy}<button class="link" onclick={async () => (run = await stopFresh())}>Stop</button>{/if}
  </div>
{/if}

<style>
  .ask { display: grid; gap: 8px; }
  label[for] { font-size: 12px; font-weight: 650; letter-spacing: 0.02em; text-transform: uppercase; color: var(--exa-muted); }
  .field {
    display: flex; align-items: flex-end; gap: 6px; padding: 6px 6px 6px 12px; border-radius: 14px; background: var(--exa-surface);
    box-shadow: inset 0 0 0 1px var(--exa-rule); transition: box-shadow 0.15s;
  }
  .field:focus-within { box-shadow: inset 0 0 0 1px var(--exa-accent), 0 0 0 3px var(--exa-accent-soft); }
  textarea { flex: 1; min-width: 0; resize: none; padding: 5px 0; border: 0; outline: none; background: none; color: var(--exa-text); font: inherit; font-size: 14px; line-height: 1.4; }
  textarea::placeholder { color: var(--exa-muted); }
  .go { flex: none; padding: 7px 16px; border: 0; border-radius: 10px; background: var(--exa-accent); color: #fff; font: inherit; font-size: 13.5px; font-weight: 650; cursor: pointer; }
  .go:hover:not(:disabled) { background: var(--exa-accent-press); }
  .go:disabled { opacity: 0.4; cursor: default; }
  .go:focus-visible, .chip:focus-visible, .link:focus-visible, .what:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 5px 10px; border: 0; border-radius: 999px; background: var(--exa-surface); box-shadow: inset 0 0 0 1px var(--exa-rule); color: var(--exa-body); font: inherit; font-size: 12.5px; cursor: pointer; text-align: left; }
  .chip:hover { box-shadow: inset 0 0 0 1px var(--exa-axis); color: var(--exa-text); }
  .meta { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--exa-muted); }
  .link { padding: 0; border: 0; background: none; color: var(--exa-accent); font: inherit; font-size: 12.5px; cursor: pointer; }
  .opts { display: flex; gap: 10px; flex-wrap: wrap; }
  .opts label { display: grid; gap: 4px; font-size: 12px; color: var(--exa-muted); }
  select { padding: 5px 8px; border: 0; border-radius: 8px; background: var(--exa-surface); box-shadow: inset 0 0 0 1px var(--exa-rule); color: var(--exa-text); font: inherit; font-size: 13px; }
  .error { margin: 0; font-size: 12.5px; color: var(--exa-warn); }
  .run { display: flex; align-items: center; gap: 10px; margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: var(--exa-surface); box-shadow: inset 0 0 0 1px var(--exa-rule); }
  .run.on { box-shadow: inset 0 0 0 1.5px var(--exa-accent); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--exa-muted); flex: none; }
  .run.busy .dot { background: var(--exa-accent); animation: pulse 1.2s ease-in-out infinite; }
  .what { flex: 1; min-width: 0; display: grid; gap: 1px; padding: 0; border: 0; background: none; color: var(--exa-text); font: inherit; text-align: left; cursor: pointer; }
  .what strong { font-size: 13px; }
  .q { font-size: 12.5px; color: var(--exa-body); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .small { font-size: 11.5px; color: var(--exa-muted); }
  @keyframes pulse { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .run.busy .dot { animation: none; } }
</style>
