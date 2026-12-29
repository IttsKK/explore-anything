<script lang="ts">
  import { formatNumber, type ScopeModel } from "@explore/engine";
  import type { Scope, Task, TaskState } from "@explore/protocol";
  import RichText from "./RichText.svelte";

  /** A step's task: predict, estimate, reach a goal, or answer. */
  interface Props {
    task: Task;
    state: TaskState;
    scope: Scope;
    model: ScopeModel;
    samples: Scope[];
    /** An estimate's guess has been set, so it can be checked. */
    guessed: boolean;
    /** A prediction's answer picked but not yet locked in. */
    chosen?: number | undefined;
    onpick: (index: number) => void;
    oncheck: () => void;
    /** Clears the answer to do the task again. */
    onretry?: () => void;
  }
  let { task, state: status, scope, model, samples, guessed, chosen, onpick, oncheck, onretry }: Props = $props();

  /** Clearing the answer, named for what the learner does next, so it never reads like Watch again (StepView). */
  const AGAIN = { predict: "Predict again", estimate: "Guess again", goal: "Do it again", choice: "Answer again" } as const;
  const KIND = { predict: ["Predict", "Predicted"], estimate: ["Estimate", "Checked"], goal: ["Your turn", "Done"], choice: ["Question", "Correct"] } as const;
  const options = $derived(task.type === "choice" || task.type === "predict" ? task.options : []);
  const picked = $derived(status.picked ?? []);
  const last = $derived(picked.at(-1));
  // Once answered, the answers not chosen glide shut so the feedback fits under them: what was
  // picked stays, with the right answer if that wasn't it. "Show all" opens them again; answering again does too.
  let all = $state(false);
  $effect(() => {
    if (!status.done) all = false;
  });
  const kept = (i: number) => !status.done || all || i === last || options[i]!.correct;
  const hidden = $derived(status.done ? options.filter((o, i) => i !== last && !o.correct).length : 0);
  // The first answer still showing has no gap above it, so the list keeps its place as others shut.
  const lead = $derived(options.findIndex((_, i) => kept(i)));

  function look(i: number): string {
    const option = options[i]!;
    if (i === last) return option.correct ? "right" : "wrong";
    // A prediction is final: once made, the right answer shows and the rest step back.
    if (task.type === "predict" && status.done) return option.correct ? "right shown" : "faded";
    // Answers already tried stay dimmed, so it's clear what's left.
    if (picked.includes(i)) return "tried";
    if (i === chosen && !status.done) return "chosen";
    return "";
  }
  /** The guess reads like its slider; the answer like the formula it names, if it has a format of its own. */
  const fmt = (n: number | undefined, of: "guess" | "answer") => {
    if (n === undefined || task.type !== "estimate") return "";
    return formatNumber(n, (of === "answer" ? model.formatOf(task.answer) : undefined) ?? model.formatOf(task.guess));
  };
</script>

<div class="task" class:done={status.done}>
  <div class="top">
    <span class="kind">
      {#if status.done}<svg class="tick" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4 5 8.8l4.5-5.3" /></svg>{/if}{KIND[task.type][status.done ? 1 : 0]}
    </span>
    {#if status.done}
      <div class="links">
        {#if hidden}<button class="link exa-hit" aria-expanded={all} onclick={() => (all = !all)}>{all ? "Show less" : `Show all ${options.length}`}</button>{/if}
        {#if onretry}<button class="link exa-hit" onclick={onretry} title="Clear your answer and start this step over">{AGAIN[task.type]}</button>{/if}
      </div>
    {/if}
  </div>
  <div class="prompt"><RichText text={task.prompt} {scope} {model} {samples} /></div>
  {#if options.length}
    <div class="choices">
      {#each options as option, i (i)}
        {@const kind = look(i)}
        {@const open = kept(i)}
        <div class="row" class:shut={!open} class:lead={i === lead} inert={!open}><div class="clip">
        <!-- Keyed on the pick count, so picking the same wrong answer again still shakes. -->
        {#key i === last ? picked.length : 0}
          <button class="choice exa-hit {kind}" disabled={status.done || kind === "tried"} aria-pressed={task.type === "predict" ? i === chosen : undefined} onclick={() => onpick(i)}>
            <span class="key" aria-hidden="true">{i + 1}</span>
            <span class="label">{option.label}</span>
            {#if kind.startsWith("right")}<svg class="mark" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4 5 8.8l4.5-5.3" /></svg>{/if}
            {#if kind === "wrong"}<svg class="mark" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 3.5l5 5M8.5 3.5l-5 5" /></svg>{/if}
          </button>
        {/key}
        </div></div>
      {/each}
    </div>
  {:else if task.type === "estimate"}
    {#if status.done}
      <div class="result">
        <div class="chip mine"><span>Your guess</span><b class="num">{fmt(status.guess, "guess")}</b></div>
        <div class="chip truth"><span>Answer</span><b class="num">{fmt(status.answer, "answer")}</b></div>
      </div>
    {:else}
      <div class="check">
        <button class="go" disabled={!guessed} onclick={oncheck}>Check</button>
        <span class="hint" class:hidden={guessed}>Set your guess with the slider</span>
      </div>
    {/if}
  {/if}
</div>

<style>
  .task { margin: 2px 0 10px; }
  /* In a narrow step column the kind chip and both links can't share a line: the links drop under it, still all there. */
  .top { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; margin-bottom: 7px; }
  .kind { flex: none; }
  .links { display: flex; flex-wrap: wrap; justify-content: flex-end; min-width: 0; margin-left: auto; margin-right: -5px; animation: appear 0.3s 0.4s var(--exa-ease-out) backwards; }
  .link {
    height: 22px; padding: 0 5px; border: 0; border-radius: 8px; background: none; font: inherit; font-size: 12px; font-weight: 600;
    color: var(--exa-muted); cursor: pointer; white-space: nowrap; transition: color 0.15s, background 0.15s;
  }
  .link:hover { color: var(--exa-text); background: var(--exa-hover); }
  .link:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .kind {
    display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border-radius: 99px;
    font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;
    color: var(--exa-accent); background: var(--exa-accent-soft); transition: color 0.25s, background 0.25s;
  }
  .done .kind { color: var(--exa-ok); background: var(--exa-ok-soft); }
  .tick { width: 11px; height: 11px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 16; animation: draw 0.35s 0.05s var(--exa-ease-out) backwards; }
  .prompt { font-size: 14px; font-weight: 650; color: var(--exa-text); line-height: 1.45; margin-bottom: 8px; transition: color 0.25s; }
  /* Once done, the ask steps back: it no longer reads as something still to do. */
  .done .prompt { color: var(--exa-muted); font-weight: 550; }

  .choices { display: grid; margin-top: 4px; }
  /*
   * Each answer's row can glide shut: a grid row eases its height to nothing (height: auto can't), and
   * its gap goes with it. Shutting waits a beat, so the answer's mark lands before the others go.
   */
  .row { display: grid; grid-template-rows: 1fr; padding-top: 6px; transition: grid-template-rows 0.4s var(--exa-ease-out), padding 0.4s var(--exa-ease-out), opacity 0.3s 0.08s; }
  .row.lead { padding-top: 0; }
  .row.shut {
    grid-template-rows: 0fr; padding-top: 0; opacity: 0;
    transition: grid-template-rows 0.42s var(--exa-ease) 0.18s, padding 0.42s var(--exa-ease) 0.18s, opacity 0.22s 0.08s;
  }
  /* Room around the answer inside its clip, so a shake or a pop isn't cut off. */
  .clip { min-height: 0; overflow: hidden; padding: 4px 6px; margin: -4px -6px; }
  .shut .clip { padding-block: 0; margin-block: 0; }
  .choice {
    display: flex; width: 100%; align-items: center; gap: 10px; font-size: 13.5px; font-weight: 600; text-align: left; padding: 8px 12px 8px 8px; border-radius: 12px; cursor: pointer;
    border: 2px solid var(--exa-rule); background: var(--exa-surface); color: var(--exa-text);
    transition: border-color 0.15s, background 0.2s, opacity 0.25s, transform 0.12s;
  }
  .choice:hover:not(:disabled) { border-color: var(--exa-faint); }
  .choice:active:not(:disabled) { transform: scale(0.985); }
  .choice:focus-visible { outline: none; border-color: var(--exa-accent); }
  .choice:disabled { cursor: default; }
  .key {
    flex: none; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; font-size: 11px; font-weight: 700;
    color: var(--exa-muted); background: var(--exa-stock); transition: color 0.2s, background 0.2s;
  }
  .label { flex: 1; }
  .mark { flex: none; width: 14px; height: 14px; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 16; animation: draw 0.3s 0.08s var(--exa-ease-out) backwards; }
  .choice.wrong { border-color: var(--exa-warn); background: var(--exa-warn-soft); animation: shake 0.36s var(--exa-ease-out); }
  .choice.wrong .key { color: #fff; background: var(--exa-warn); }
  .choice.wrong .mark { stroke: var(--exa-warn); }
  .choice.right { border-color: var(--exa-ok); background: var(--exa-ok-soft); animation: pop 0.38s var(--exa-spring); }
  .choice.right.shown { animation: none; }
  .choice.right .key { color: #fff; background: var(--exa-ok); }
  .choice.right .mark { stroke: var(--exa-ok); }
  .choice.tried { opacity: 0.45; }
  .choice.tried .label { text-decoration: line-through; text-decoration-color: var(--exa-faint); }
  .choice.faded { opacity: 0.45; }
  .choice.chosen { border-color: var(--exa-accent); background: var(--exa-accent-soft); }
  .choice.chosen .key { color: #fff; background: var(--exa-accent); }

  .check { display: flex; align-items: center; gap: 12px; margin-top: 4px; }
  .go {
    height: 34px; padding: 0 18px; border: 0; border-radius: 10px; font-size: 13.5px; font-weight: 700; cursor: pointer;
    background: var(--exa-accent); color: #fff; box-shadow: 0 2px 0 var(--exa-accent-press); transition: opacity 0.2s, transform 0.1s, box-shadow 0.1s;
  }
  .go:active:not(:disabled) { transform: translateY(1px); box-shadow: 0 1px 0 var(--exa-accent-press); }
  .go:disabled { opacity: 0.35; cursor: default; }
  .hint { font-size: 12.5px; color: var(--exa-muted); transition: opacity 0.25s; }
  .hint.hidden { opacity: 0; }
  .result { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 4px; }
  .chip { display: grid; gap: 1px; padding: 7px 12px; border-radius: 12px; animation: pop 0.38s var(--exa-spring) backwards; }
  .chip span { font-size: 11.5px; font-weight: 600; color: var(--exa-muted); }
  .chip b { font-size: 17px; font-weight: 750; }
  .mine { background: var(--exa-accent-soft); }
  .mine b { color: var(--exa-accent); }
  .truth { background: var(--exa-ok-soft); animation-delay: 0.12s; }
  .truth b { color: var(--exa-ok); }

  @keyframes shake { 20% { transform: translateX(-5px); } 40% { transform: translateX(4px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(1px); } }
  @keyframes pop { 0% { transform: scale(0.96); } 55% { transform: scale(1.02); } 100% { transform: none; } }
  @keyframes draw { from { stroke-dashoffset: 16; } }
  @keyframes appear { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .choice, .chip, .mark, .tick, .links { animation: none !important; } .row { transition: none; } }
</style>
