<script lang="ts">
  import { chapterOf, chapterPlan, isDone } from "@explore/engine";
  import type { Workspace } from "@explore/protocol";
  import Icon from "../chrome/Icon.svelte";

  /**
   * How far through the chapter. A segment fills once its step is finished: its task done, or passed when it has none.
   * One passed with its task left undone (skipped) is only tinted.
   * The step the learner is on is marked, not filled, so it never looks finished before it is
   * (`complete`: the chapter is over, none is marked). Steps still being written shimmer.
   * The count at the end is the way to every step: it opens the outline.
   */
  let { workspace: ws, complete = false, onopen }: { workspace: Workspace; complete?: boolean; onopen: () => void } = $props();
  const steps = $derived(chapterPlan(ws, chapterOf(ws, ws.at).id));
  const here = $derived(steps.findIndex((p) => p.id === ws.at));
  const passed = (i: number) => complete || i < here;
  const finished = (id: string, i: number) => (ws.steps[id]?.task ? isDone(ws, id) : passed(i));
</script>

<button class="progress exa-hit" onclick={onopen} title="All steps" aria-label="Step {here + 1} of {steps.length}. See all steps">
  <span class="bar">
    {#each steps as entry, i (entry.id)}
      <i class:done={finished(entry.id, i)} class:skipped={passed(i) && !finished(entry.id, i)} class:here={!complete && i === here} class:building={!(entry.id in ws.steps)}></i>
    {/each}
  </span>
  <span class="count num"><Icon name="list" size={13} />{complete ? steps.length : here + 1} / {steps.length}</span>
</button>

<style>
  /* At the top of a scrolling panel its hit area can't reach past it, so it's at least --exa-hit tall itself (narrow windows), taking the extra from the gap below. */
  .progress { display: flex; align-items: center; gap: 8px; width: 100%; min-height: var(--exa-hit, 0px); margin: 0 0 calc(12px - max(0px, var(--exa-hit, 0px) - 30px) / 2); padding: 2px 0; border: 0; background: none; cursor: pointer; color: inherit; }
  .bar { flex: 1; display: flex; gap: 4px; min-width: 0; }
  /* Each segment fills from the left as the learner reaches it, and empties the same way going back. */
  i { position: relative; flex: 1; height: 5px; border-radius: 99px; background: var(--exa-hover); overflow: hidden; transition: background 0.3s; }
  i::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--exa-accent); transform: scaleX(0); transform-origin: left; transition: transform 0.45s var(--exa-ease-out); }
  i.done::after { transform: none; }
  i.skipped { background: var(--exa-accent-soft); }
  /* Where they are: a ring in the accent, filling once the step is done. */
  i.here { box-shadow: inset 0 0 0 1.5px var(--exa-accent); background: var(--exa-accent-soft); }
  i.building:not(.done):not(.here) { background: linear-gradient(90deg, var(--exa-hover), var(--exa-faint), var(--exa-hover)) 0 0 / 200% 100%; animation: shimmer 1.4s linear infinite; }
  /* The count reads as a button: the list icon says it opens every step. */
  .count {
    flex: none; display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px 0 8px; border-radius: 99px;
    font-size: 11.5px; font-weight: 650; color: var(--exa-muted); background: var(--exa-stock); transition: background 0.15s, color 0.15s;
  }
  .progress:hover .count, .progress:focus-visible .count { background: var(--exa-hover); color: var(--exa-text); }
  .progress:focus-visible { outline: none; }
  .progress:focus-visible .count { box-shadow: 0 0 0 2px var(--exa-accent); }
  @keyframes shimmer { to { background-position: -200% 0; } }
  @media (prefers-reduced-motion: reduce) { i.building { animation: none; } }
</style>
