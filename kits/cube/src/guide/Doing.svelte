<script lang="ts">
  import { parseMoves } from "../model/cube.ts";
  import { isWhole, sayOn } from "../model/words.ts";
  import type { Method } from "../model/learn.ts";
  import type { Part, Task } from "../model/task.ts";
  import type { Prefs } from "../stage/look.ts";
  import type { Journey } from "./journey.svelte.ts";
  import Progress from "./Progress.svelte";
  import type { GuideState } from "./spec.ts";
  import Turns from "./Turns.svelte";

  /** What to do now: a task to try on their own, or the turns one by one. */
  interface Props {
    goal: GuideState["goal"];
    method: Method;
    j: Journey;
    task: Task | undefined;
    trying: boolean;
    toHold: boolean;
    theirs: boolean;
    /** There's something to say about how this stage works. */
    canTeach: boolean;
    said: { title: string; why: string };
    part: Part | undefined;
    note: string;
    good: boolean;
    demo: boolean;
    pieces: { done: number; of: number } | undefined;
    press: Prefs["press"];
    /** A square of the scan can still be put right. */
    canFix: boolean;
    onfix(): void;
    onscan(): void;
    ondone(): void;
    onreveal(): void;
    onteach(): void;
    onnext(): void;
    onback(): void;
    onagain(): void;
  }
  let { goal, method, j, task, trying, toHold, theirs, canTeach, said, part, note, good, demo, pieces, press, canFix, onfix, onscan, ondone, onreveal, onteach, onnext, onback, onagain }: Props = $props();
  const now = $derived(trying && task ? { title: task.title, why: task.blind ?? task.say } : said);
  /** Learning, the turn to make is the headline, and what it does goes under it. */
  const turn = $derived(goal === "learn" && !trying && !toHold && !j.planning ? j.next : undefined);
  const label = $derived(press === "all" ? (theirs ? "I've done these" : "Do this part") : press === "1" ? (theirs ? "I've done it" : "Next turn") : theirs ? `I've done ${press}` : `Next ${press} turns`);
</script>

<div class="words">
  {#if !toHold && (goal === "learn" || !j.done)}<Progress learning={goal === "learn"} {method} stage={part?.stage} over={j.done || j.solved} at={j.spot.part + 1} of={j.parts.length} {pieces} />{/if}
  {#key turn ? j.at : now.title}<h3>{turn ? sayOn(turn, j.now) : now.title}</h3>{/key}
  {#if note && !j.solved && !(trying && good)}<p class="note" class:good>{note}</p>{/if}
  {#if j.planning || now.why || turn}<p>{j.planning ? "Working it out…" : turn && isWhole(turn) ? "Keep hold of all of it." : now.why}</p>{/if}
</div>
{#if trying && task}
  {#if task.pattern && !task.blind}<Turns moves={parseMoves(task.pattern)} />{/if}
  <div class="ways">
    <div class="ways pair">
      <button class="main" onclick={ondone}>Done, what's next?</button>
      <button class="plain" onclick={onreveal} title="Looks at your cube again, then helps with this one">I'm stuck, scan it</button>
    </div>
    <div class="ways row small solo"><span class="tip">The picture is how it should end up.</span>{#if canTeach}<button class="quiet" onclick={onteach}>Watch how again</button>{/if}</div>
  </div>
{:else}
  {#if part && !toHold && !j.solved}<Turns moves={part.moves} made={j.done ? part.moves.length : j.spot.made} next={turn ? undefined : j.next} cube={j.now} over={j.done} />{/if}
  {#if goal !== "play"}
    <div class="ways">
      <div class="ways row go">
        <button class="plain back" disabled={!j.canBack && !(theirs && !toHold)} onclick={onback}>Back</button>
        {#if j.done || (j.solved && !j.next && !toHold && !j.planning)}
          <button class="main" onclick={onagain}>{theirs ? "Scan it again" : demo ? "Do it again" : "Another cube"}</button>
        {:else}
          <button class="main" disabled={j.planning} onclick={onnext}>{toHold ? "I'm holding it" : label}<kbd>space</kbd></button>
        {/if}
      </div>
      {#if theirs && turn && j.at < 3}<p class="tip">Turn yours, then press. Or turn this one the same way.</p>{/if}
      {#if toHold}<div class="ways row small"><button class="quiet" onclick={onscan}>Scan again</button>{#if canFix}<button class="quiet" onclick={onfix}>A square is wrong</button>{/if}</div>{/if}
    </div>
  {/if}
{/if}
