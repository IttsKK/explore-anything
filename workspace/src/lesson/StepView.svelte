<script lang="ts">
  import { taskState } from "@explore/engine";
  import type { LessonStep } from "@explore/protocol";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
  import { checkGuess, choose } from "../runtime/tasks.ts";
  import { canReplay, replay } from "../runtime/navigation.ts";
  import Icon from "../chrome/Icon.svelte";
  import { samplesFor, slotNow, slotSizers } from "./present.ts";
  import RichText from "./RichText.svelte";
  import Simplified from "./Simplified.svelte";
  import Slot from "./Slot.svelte";
  import TaskView from "./TaskView.svelte";

  /** One step: its words, its task and the live slot under them. */
  let { rt, step }: { rt: WorkspaceRuntime; step: LessonStep } = $props();

  // Sized once per step for everything the learner could do in it.
  const samples = $derived(samplesFor(step, rt.entry, rt.model));
  const state = $derived(taskState(rt.workspace, step.id));
  const sizers = $derived(slotSizers(step, samples, rt.model, state));
</script>

{#key `${step.id}:${step.revision}`}
  <article class="step" style:--from="{rt.direction * 12}px">
    <div class="title">
      <h2>{step.title}</h2>
      <!-- Watch again only replays the picture; answering again is the task's own button (TaskView). -->
      {#if canReplay(rt)}
        <button class="replay exa-hit" title="Play this step's animation again from the start. Your answer is kept." onclick={() => replay(rt)}><Icon name="replay" size={13} />Watch again</button>
      {/if}
    </div>
    <div class="text"><RichText text={step.text} scope={rt.shown} model={rt.model} {samples} /></div>
    {#if step.task}
      <TaskView task={step.task} {state} scope={rt.shown} model={rt.model} {samples} guessed={rt.guessed} chosen={rt.chosen} onpick={(i) => choose(rt, i)} oncheck={() => checkGuess(rt)} onretry={() => rt.retry()} />
    {/if}
    {#if step.simplified}<Simplified text={step.simplified} />{/if}
    <Slot shown={slotNow(rt, step)} {sizers} scope={rt.shown} model={rt.model} />
  </article>
{/key}

<style>
  .step { animation: rise 0.4s var(--exa-ease-out); }
  .title { display: flex; align-items: flex-start; gap: 8px; margin: 0 0 8px; }
  h2 { flex: 1; min-width: 0; font-size: 19px; line-height: 1.25; font-weight: 750; margin: 0; letter-spacing: -0.01em; color: var(--exa-text); }
  /* Only on steps with beats: quiet until wanted. */
  .replay {
    flex: none; display: inline-flex; align-items: center; gap: 5px; height: 24px; margin-top: 0; padding: 0 9px 0 7px;
    border: 0; border-radius: 12px; background: var(--exa-stock); color: var(--exa-muted); font: inherit; font-size: 12px; font-weight: 600;
    cursor: pointer; transition: color 0.15s, background 0.15s;
  }
  .replay:hover, .replay:focus-visible { color: var(--exa-accent); outline: none; }
  .replay:focus-visible { box-shadow: 0 0 0 2px var(--exa-accent); }
  .text { font-size: 14px; line-height: 1.55; color: var(--exa-body); margin-bottom: 10px; }
  /* Steps come in from the side the learner is heading (or rise in place when a step starts again), never further than the panel's gutter (StepsPanel), so the slide isn't clipped. */
  @keyframes rise { from { opacity: 0; transform: translate(var(--from, 0), 6px); } }
  @media (prefers-reduced-motion: reduce) { .step { animation: none; } }
</style>
