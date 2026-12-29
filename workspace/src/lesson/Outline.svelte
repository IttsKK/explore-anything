<script lang="ts">
  import { chapterFinished, chapterPlan, chaptersOf, hasProgress, isFinished, wasUpdated } from "@explore/engine";
  import type { Workspace } from "@explore/protocol";
  import Icon from "../chrome/Icon.svelte";

  /**
   * The plan, written in as the AI sends it; steps that are ready can be opened.
   * Once the learner has started, it marks what they've finished and offers to start over.
   */
  interface Props {
    workspace: Workspace;
    /** Where the learner is, once they've started. */
    here: string | undefined;
    onopen: (id: string) => void;
    onstartover?: () => void;
  }
  let { workspace: ws, here, onopen, onstartover }: Props = $props();

  const chapters = $derived(chaptersOf(ws).map((c) => ({ ...c, steps: chapterPlan(ws, c.id), finished: chapterFinished(ws, c.id) })));
  const ready = $derived(ws.plan.filter((p) => p.id in ws.steps).length);
  const all = $derived(ready === ws.plan.length);
  const tryable = $derived(Object.values(ws.steps).filter((s) => s.task).length);
  const finished = $derived(ws.plan.filter((p) => isFinished(ws, p.id)).length);
  const started = $derived(here !== undefined);
  const meta = $derived.by(() => {
    if (!ready) return "";
    if (started) return `${finished} of ${ws.plan.length} done`;
    const count = all ? `${ws.plan.length} steps` : `${ready} of ${ws.plan.length} steps ready`;
    return tryable ? `${count} · ${tryable} to try yourself` : count;
  });
  // Starting over clears answers, so it asks once before it does, in view even at the foot of a long outline.
  let confirming = $state(false);
  const inView = (el: HTMLElement) => el.scrollIntoView({ block: "nearest", behavior: "smooth" });
</script>

<div class="outline">
  <div class="kicker" class:ready={all}>
    {#if !all}<span class="spin" aria-hidden="true"></span>Building your lesson{:else if started}All steps{:else}✓ Ready{/if}
  </div>
  <h2>{ws.title}</h2>
  {#each chapters as chapter, c (chapter.id)}
    {#if chapters.length > 1}
      <h3 class:first={c === 0} class:finished={started && chapter.finished}>
        {#if started && chapter.finished}<svg class="tick" viewBox="0 0 12 12" aria-label="Finished"><path d="M2.5 6.4 5 8.8l4.5-5.3" /></svg>{/if}
        <span>Chapter {c + 1}{#if chapter.title !== ws.title}<span class="sep">·</span>{chapter.title}{/if}</span>
      </h3>
    {/if}
    <ol>
      {#each chapter.steps as entry, i (entry.id)}
        {@const step = ws.steps[entry.id]}
        {@const done = started && isFinished(ws, entry.id)}
        <li class:ready={step} class:pending={!step} class:here={entry.id === here} class:done>
          <button disabled={!step} onclick={() => onopen(entry.id)}>
            <span class="n num">
              {#if done}<svg viewBox="0 0 12 12" aria-label="Done"><path d="M2.5 6.4 5 8.8l4.5-5.3" /></svg>{:else}{i + 1}{/if}
            </span>
            <span class="label">{entry.title}</span>
            {#if wasUpdated(ws, entry.id)}<span class="updated">Updated</span>{/if}
          </button>
        </li>
      {/each}
    </ol>
  {/each}
  <div class="foot">
    <p class="meta num">{meta}</p>
    {#if onstartover && started && hasProgress(ws)}
      {#if confirming}
        <span class="confirm" use:inView>
          Clear your answers?
          <button class="link strong exa-hit" onclick={() => { confirming = false; onstartover(); }}>Start over</button>
          <button class="link exa-hit" onclick={() => (confirming = false)}>Cancel</button>
        </span>
      {:else}
        <button class="link exa-hit" onclick={() => (confirming = true)}><Icon name="reset" size={13} />Start over</button>
      {/if}
    {/if}
  </div>
</div>

<style>
  .kicker { display: flex; align-items: center; gap: 7px; font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--exa-accent); margin-bottom: 6px; }
  .kicker.ready { color: var(--exa-ok); }
  .spin { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--exa-accent-soft); border-top-color: var(--exa-accent); animation: spin 0.8s linear infinite; }
  h2 { font-size: 19px; line-height: 1.25; font-weight: 750; margin: 0 0 14px; letter-spacing: -0.01em; }
  h3 { display: flex; align-items: center; gap: 6px; margin: 16px 0 4px 4px; font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--exa-muted); animation: rise 0.35s var(--exa-ease-out); }
  h3.first { margin-top: 0; }
  h3.finished { color: var(--exa-ok); }
  .tick { flex: none; width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .sep { margin: 0 6px; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  li { animation: rise 0.35s var(--exa-ease-out); }
  li > button {
    width: 100%; display: flex; align-items: center; gap: 10px; padding: 6px 8px 6px 4px; border: 0; border-radius: 10px; background: none;
    font-size: 13.5px; font-weight: 600; text-align: left; color: var(--exa-text); cursor: pointer;
  }
  li > button:disabled { cursor: default; }
  .here > button { background: var(--exa-stock); }
  .ready > button:hover { background: var(--exa-hover); }
  .n {
    flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 11.5px; font-weight: 700;
    background: var(--exa-hover); color: var(--exa-muted); transition: background 0.3s, color 0.3s;
  }
  .ready .n { background: var(--exa-accent-soft); color: var(--exa-accent); }
  /* Finished: the same solid check as the recap's. */
  .done .n { background: var(--exa-ok); color: #fff; }
  .n svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .label { flex: 1; min-width: 0; }
  .pending .label {
    background: linear-gradient(90deg, var(--exa-muted) 0%, var(--exa-faint) 50%, var(--exa-muted) 100%) 0 0 / 200% 100%;
    -webkit-background-clip: text; background-clip: text; color: transparent; animation: shimmer 1.4s linear infinite;
  }
  .updated { flex: none; font-size: 10.5px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--exa-accent); }
  .foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; margin-top: 12px; min-height: 24px; }
  .meta { margin: 0; font-size: 12.5px; color: var(--exa-muted); }
  .confirm { display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; color: var(--exa-muted); }
  .link {
    display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; padding: 4px 6px; border-radius: 8px;
    font: inherit; font-size: 12.5px; color: var(--exa-muted); cursor: pointer; transition: color 0.15s, background 0.15s;
  }
  .link:hover { color: var(--exa-text); background: var(--exa-hover); }
  .link.strong { color: var(--exa-warn); font-weight: 650; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes shimmer { to { background-position: -200% 0; } }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { li, h3, .spin, .pending .label { animation: none; } }
</style>
