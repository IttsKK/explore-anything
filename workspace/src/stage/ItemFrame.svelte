<script lang="ts">
  import type { ComponentContext } from "@explore/kit-core";
  import { untrack } from "svelte";
  import type { Item } from "@explore/protocol";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
  import type { Box } from "../layout/responsive.ts";
  import { valueHeld } from "@explore/engine";
  import { answerTapped, awaitingPrediction, controlLocked, holdNow } from "../runtime/tasks.ts";

  let { rt, item, box }: { rt: WorkspaceRuntime; item: Item; box: Box } = $props();

  const View = $derived(rt.views.get(item.kind));
  let frame: HTMLElement;

  // Newly added components come into view, so the learner sees them draw in.
  $effect(() => {
    if (rt.focus?.id !== item.id) return;
    const t = setTimeout(() => {
      const view = frame.closest(".visual")?.getBoundingClientRect();
      const box = frame.getBoundingClientRect();
      if (view && box.top >= view.top && box.top < view.bottom - 80) return; // its top is already in view
      frame.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    return () => clearTimeout(t);
  });
  const flashing = $derived(rt.flash?.ids.includes(item.id) ? rt.flash.stamp : undefined);

  const liveOf = (runtime: typeof rt, id: string) => runtime.stage.items.find((i) => i.id === id)?.live ?? {};

  // The context is fixed for the life of the frame: frames are keyed by item id.
  const ctx: ComponentContext = untrack(() => {
    const id = item.id;
    const runtime = rt;
    return {
      id,
      enterDelay: runtime.enterDelays.get(id) ?? 0,
      change: (patch, summary) => runtime.learnerChange(id, patch, summary),
      publish: (values) => runtime.publish(id, values),
      onAction: (name, run) => runtime.actions.register(id, name, run),
      waiting: () => awaitingPrediction(runtime),
      step: () => runtime.workspace.at,
      guess: () => answerTapped(runtime),
      touring: (on) => { if (on) runtime.touring = id; else if (runtime.touring === id) runtime.touring = undefined; },
      calling: (on) => { if (on) runtime.calling = id; else if (runtime.calling === id) runtime.calling = undefined; },
      acted: () => { runtime.acted = true; },
      ...(runtime.host.keepRecording ? { keepRecording: (name: string, data: Blob) => runtime.host.keepRecording!(name, data) } : {}),
      record: (summary, detail) => runtime.learnerRecord(id, summary, detail),
      isLive: (path) => path in liveOf(runtime, id),
      writable: (path) => {
        const hold = holdNow(runtime);
        if (hold.all) return false;
        const expr = liveOf(runtime, id)[path];
        if (expr === undefined) return true;
        // A value held until the learner predicts, locked by the step or kept as a checked guess can't be dragged either.
        return expr in runtime.model.values && !controlLocked(runtime, expr) && !valueHeld(hold, expr);
      },
    };
  });
</script>

<section
  bind:this={frame}
  class="frame"
  style:transform="translate({box.x}px, {box.y}px)"
  style:width="{box.w}px"
  style:height="{box.h}px"
  aria-label={item.kind}
  data-item={item.id}
>
  <div class="content">
    {#if View}
      <!-- One component failing never takes the window down; it says so quietly instead. -->
      <svelte:boundary onerror={(e) => console.error(`[exa] ${item.kind} failed:`, e)}>
        <View state={item.state} display={item.display} {ctx} />
        {#snippet failed()}
          <p class="missing">This part couldn't be drawn.</p>
        {/snippet}
      </svelte:boundary>
    {:else}
      <p class="missing">{item.kind} isn't available.</p>
    {/if}
  </div>
  {#key flashing}
    {#if flashing}<span class="flash" aria-hidden="true"></span>{/if}
  {/key}
</section>

<style>
  /* Components sit directly on the stage's panel. */
  .frame {
    position: absolute; left: 0; top: 0; container-type: size; display: flex; flex-direction: column;
    box-sizing: border-box; border-radius: 16px;
    transition: transform 0.45s var(--exa-ease), width 0.45s var(--exa-ease), height 0.45s var(--exa-ease);
  }
  /* The component's own box: a flex column, so its root fills it whether it uses flex: 1 or height: 100%. */
  .content { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
  .missing { margin: auto; color: var(--exa-muted); font-size: 13px; }
  /* Behind what's in it, so it never covers a word. Drawn inside the frame: the stage clips anything outside it, and a frame often fills the stage. */
  .flash {
    position: absolute; inset: 0; z-index: -1; border-radius: 16px; pointer-events: none;
    box-shadow: inset 0 0 0 2px var(--exa-ok), inset 0 0 0 8px var(--exa-ok-soft); opacity: 0; animation: flash 1.2s var(--exa-ease-out);
  }
  @keyframes flash { 15% { opacity: 0.9; } 100% { opacity: 0; } }
</style>
