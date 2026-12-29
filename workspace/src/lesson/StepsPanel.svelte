<script lang="ts">
  import { chapterOf, chaptersOf, isDone } from "@explore/engine";
  import { back, canGoBack, canSkip, enter, next, nextChapter, skip, start } from "../runtime/navigation.ts";
  import { checkGuess, choose, lockIn, seeWhatHappens } from "../runtime/tasks.ts";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";
  import Outline from "./Outline.svelte";
  import Progress from "./Progress.svelte";
  import Recap from "./Recap.svelte";
  import Flag from "./Flag.svelte";
  import GuestLine from "./GuestLine.svelte";
  import { recapOf } from "./recap.ts";
  import StepView from "./StepView.svelte";

  /** The reading side of the window: the plan or the current step, and the way forward. */
  let { rt }: { rt: WorkspaceRuntime } = $props();

  const ws = $derived(rt.workspace);
  const single = $derived(ws.plan.length === 1);
  // A one-step lesson has no way on, but its prediction still needs its button until it's answered.
  const answering = $derived(rt.view === "step" && ws.steps[ws.at] !== undefined && ((ws.steps[ws.at]!.task?.type === "predict" && !isDone(ws, ws.at)) || rt.revealHeld));
  const closing = $derived(single && !answering);
  const step = $derived(rt.view === "step" ? ws.steps[ws.at] : undefined);
  const index = $derived(ws.plan.findIndex((p) => p.id === ws.at));
  const following = $derived(ws.plan[index + 1]);
  const chaptered = $derived(chaptersOf(ws).length > 1);
  const chapter = $derived(chapterOf(ws, ws.at));
  const chapterNumber = $derived(chaptersOf(ws).findIndex((c) => c.id === chapter.id) + 1);
  const ending = $derived(following === undefined || chapterOf(ws, following.id).id !== chapter.id);
  const recap = $derived(rt.view === "recap" ? recapOf(ws, (n) => rt.model.formatOf(n)) : undefined);
  const after = $derived(rt.view === "recap" ? nextChapter(rt) : undefined);

  /**
   * The main button: Start / Back to the lesson in the outline; Lock it in (a prediction),
   * Continue, Still writing… or Finish on a step; Next chapter (or back to the lesson) on a recap.
   */
  const action = $derived.by(() => {
    if (rt.view === "recap") {
      if (!after) return { label: "Back to the lesson", enabled: true, run: () => start(rt) };
      return { label: after.first ? "Next chapter" : "Still writing…", enabled: after.first !== undefined, run: () => after.first && enter(rt, after.first) };
    }
    if (!step) {
      const ready = ws.plan.some((p) => p.id in ws.steps);
      return { label: rt.started ? "Back to the lesson" : "Start", enabled: ready && ws.at in ws.steps, run: () => start(rt) };
    }
    const done = isDone(ws, step.id);
    // A prediction is locked in with the main button, where the way on always is.
    if (step.task?.type === "predict" && !done) return { label: "Lock it in", enabled: rt.chosen !== undefined, run: () => lockIn(rt) };
    if (rt.revealHeld) return { label: "See what happens", enabled: true, run: () => seeWhatHappens(rt) };
    if (ending || !following) return { label: following ? "Finish chapter" : "Finish", enabled: done, run: () => next(rt) };
    const written = following.id in ws.steps;
    return { label: done && !written ? "Still writing…" : "Continue", enabled: done && written, run: () => next(rt) };
  });

  // Continue gives a small nudge the moment the step's task is done, so the way on is obvious,
  // and the feedback that just appeared scrolls into view if the step still runs long once the
  // answers not chosen have glided shut (TaskView): only as far as it needs, so the title stays if it can.
  let nudge = $state(0);
  let seen = { id: "", done: false };
  $effect(() => {
    const id = step?.id ?? "";
    const done = step ? isDone(ws, id) : false;
    if (id === seen.id && done && !seen.done) {
      nudge++;
      setTimeout(showFeedback, reduced() ? 80 : 640);
    }
    // A new step starts at its top, wherever the last one was scrolled to; so does one tried again (Retry).
    if (id !== seen.id) head?.scrollTo({ top: 0 });
    else if (!done && seen.done) head?.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
    seen = { id, done };
  });

  // A wrong answer leaves the step open, and its words are why: they come into view just as a right one's do.
  let heard: unknown;
  $effect(() => {
    const said = rt.message;
    const open = step ? !isDone(ws, step.id) : false;
    if (said && said !== heard && open) setTimeout(showFeedback, reduced() ? 80 : 240);
    heard = said;
  });

  // A step longer than the panel fades at whichever edge has more beyond it, by as much as is
  // hidden there: a step a few pixels too long gets a few pixels of fade, not a veil over its last line.
  let head = $state<HTMLDivElement>();
  let flow = $state<HTMLDivElement>();
  let more = $state(0);
  let above = $state(0);
  const measure = () => {
    if (!head) return;
    const below = head.scrollHeight - head.scrollTop - head.clientHeight;
    more = below > 2 ? Math.min(32, below) : 0;
    above = head.scrollTop > 2 ? Math.min(28, head.scrollTop) : 0;
  };
  $effect(() => {
    if (!head || !flow) return;
    const observer = new ResizeObserver(measure);
    observer.observe(head);
    observer.observe(flow);
    return () => observer.disconnect();
  });
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Scrolls just enough to show the feedback clear of the fade at the panel's foot. */
  function showFeedback() {
    const slot = head?.querySelector("[data-slot]");
    if (!head || !slot) return;
    const below = slot.getBoundingClientRect().bottom - head.getBoundingClientRect().bottom + 36;
    if (below > 0) head.scrollTo({ top: Math.min(head.scrollTop + below, head.scrollHeight - head.clientHeight), behavior: reduced() ? "auto" : "smooth" });
  }

  /** Enter moves on (or checks an estimate); 1–5 pick an answer. Typing in a field or pressing a button is left alone. */
  function keydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;
    // Esc closes the outline opened mid-lesson.
    if (e.key === "Escape" && rt.view === "outline" && rt.started) return start(rt);
    const task = step?.task;
    if (e.key === "Enter" && !target?.closest("button")) {
      if (task?.type === "estimate" && !isDone(ws, step!.id)) {
        if (rt.guessed) checkGuess(rt);
      } else if (action.enabled) action.run();
      return;
    }
    const n = Number(e.key);
    if (step && (task?.type === "choice" || task?.type === "predict") && n >= 1 && n <= task.options.length && !isDone(ws, step.id)) choose(rt, n - 1);
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="steps" class:single>
  <div class="head" class:more={more > 0} class:above={above > 0} style:--top="{above}px" style:--bottom="{more}px" bind:this={head} onscroll={measure}>
    <div class="flow" bind:this={flow}>
    <div>
    {#if recap}
      {#if !single}<Progress workspace={ws} complete onopen={() => (rt.view = "outline")} />{/if}
      {#key chapter.id}<Recap {recap} guest={rt.host.guest} then={after?.title} />{/key}
    {:else if step}
      {#if chaptered}<div class="chapter">Chapter {chapterNumber}{#if chapter.title !== ws.title}<span class="sep">·</span>{chapter.title}{/if}</div>{/if}
      {#if !single}<Progress workspace={ws} onopen={() => (rt.view = "outline")} />{/if}
      <StepView {rt} {step} />
    {:else if single}
      <div class="writing"><span class="spin" aria-hidden="true"></span>Writing…</div>
    {:else}
      <Outline workspace={ws} here={rt.started ? ws.at : undefined} onopen={(id) => start(rt, id)} onstartover={() => rt.startOver()} />
    {/if}
    </div>
    <!-- At the foot of the step when there's room, after it when it runs long: it never takes a line of its own from the step. -->
    {#if step && !closing && !rt.host.guest}{#key step.id}<Flag onflag={(note) => rt.flag(note)} />{/key}{/if}
    </div>
  </div>
  <div class="foot">
  {#if closing && rt.host.guest}
    <p class="hint"><GuestLine guest={rt.host.guest} /></p>
  {:else if closing}
    <!-- One line: where to go next on the left, the flag on the right. -->
    <div class="end">
      <p class="hint">Ask in chat to go further.</p>
      {#if step}{#key step.id}<Flag onflag={(note) => rt.flag(note)} />{/key}{/if}
    </div>
  {:else}
    <nav class="nav">
      {#if step}<button class="btn back exa-hit" disabled={!canGoBack(rt)} onclick={() => back(rt)}>Back</button>{/if}
      <!-- Moving on needs the task done; not wanting to do it is a different button, and a quieter one. -->
      {#if step && canSkip(rt)}<button class="btn skip exa-hit" onclick={() => skip(rt)}>Skip</button>{/if}
      {#if recap && after}<button class="btn back exa-hit" onclick={() => start(rt)}>Back</button>{/if}
      <!-- The end of the lesson: the way to play it again. -->
      {#if recap && !after}<button class="btn back exa-hit" onclick={() => rt.startOver()}>Start over</button>{/if}
      {#key nudge}
        <button class="btn next exa-hit" class:nudge={nudge > 0} disabled={!action.enabled} onclick={action.run}>{action.label}</button>
      {/key}
    </nav>
  {/if}
  </div>
</div>

<style>
  .steps { display: flex; flex-direction: column; min-height: 0; padding: 4px 4px 0 6px; }
  /*
   * A long step scrolls under its buttons rather than running into them. Its gutter reaches into the
   * space beside the panel, so a step sliding in (StepView) is never cut off by the scroll box's edge.
   */
  .head { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; margin: 0 -16px; padding: 0 16px 4px; }
  .head { --top: 0px; --bottom: 0px; display: flex; flex-direction: column; }
  .flow { flex: 1 0 auto; display: flex; flex-direction: column; justify-content: space-between; }
  .head.above, .head.more { mask-image: linear-gradient(to bottom, transparent, #000 var(--top), #000 calc(100% - var(--bottom)), transparent); }
  .chapter { font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--exa-muted); margin: 2px 0 -4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sep { margin: 0 6px; }
  .writing { display: flex; align-items: center; gap: 8px; color: var(--exa-muted); font-size: 13px; padding-top: 6px; }
  .spin { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--exa-accent-soft); border-top-color: var(--exa-accent); animation: spin 0.8s linear infinite; }
  .end { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-top: 6px; }
  .end :global(.flag) { flex: 1 1 auto; min-width: 0; margin-top: 0; padding-top: 0; }
  .hint { margin: 0; font-size: 12px; color: var(--exa-muted); white-space: nowrap; }
  .foot { flex-shrink: 0; }
  /* With or without the flag above it, the foot sits at the bottom. */
  .head + .foot { margin-top: auto; }
  .nav { display: flex; gap: 8px; padding-top: 6px; }
  .btn { font-size: 14px; font-weight: 700; border: 0; border-radius: 12px; height: 40px; padding: 0 16px; cursor: pointer; transition: transform 0.1s, box-shadow 0.1s, opacity 0.2s; }
  .back { background: var(--exa-stock); color: var(--exa-muted); }
  .back:disabled { opacity: 0; pointer-events: none; }
  .skip { background: none; color: var(--exa-muted); font-weight: 600; padding: 0 10px; }
  .skip:hover { color: var(--exa-text); background: var(--exa-hover); }
  .next { flex: 1; background: var(--exa-accent); color: #fff; box-shadow: 0 3px 0 var(--exa-accent-press); }
  .next:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 1px 0 var(--exa-accent-press); }
  .next:disabled { opacity: 0.38; cursor: default; }
  .next.nudge { animation: nudge 0.5s 0.15s var(--exa-spring) backwards; }
  @keyframes nudge { 0% { transform: scale(1); } 40% { transform: scale(1.04); } 100% { transform: scale(1); } }
  @media (prefers-reduced-motion: reduce) { .next.nudge { animation: none; } }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
