<script lang="ts">
  import { parseMoves, SPOTS } from "../model/cube.ts";
  import { stepsFor } from "../model/steps.ts";
  import { isWhole, sayOn } from "../model/words.ts";
  import { stagesOf, type Method } from "../model/learn.ts";
  import type { Leg } from "../model/legs.ts";
  import { spotsOf, type Part, type Task } from "../model/task.ts";
  import type { Prefs } from "../stage/look.ts";
  import type { Journey } from "./journey.svelte.ts";
  import Progress from "./Progress.svelte";
  import type { GuideState } from "./spec.ts";
  import Steps from "./Steps.svelte";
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
    /** They've turned it their own way, so what it looks like now isn't known. */
    own: boolean;
    /** The piece to find doesn't show from the front. */
    behindIt: boolean;
    /** Showing what the task ends up looking like. */
    ahead: boolean;
    /** There's something to say about how this stage works. */
    canTeach: boolean;
    said: { title: string; why: string };
    part: Part | undefined;
    note: string;
    good: boolean;
    demo: boolean;
    /** The steps left of a piece they're working out with hints. */
    legs: Leg[];
    /** A step they've done, being played to compare with theirs, and how many of its turns have been. */
    checking: { leg: Leg; stage: string; differs?: boolean } | undefined;
    checked: number;
    /** They've asked what to look at. */
    nudge: boolean;
    pieces: { done: number; of: number } | undefined;
    /** Something to try on this piece, now they know the steps. */
    tryIt: string;
    oncheck(): void;
    onreveal(): void;
    ondiffers(): void;
    onredo(): void;
    onownway(): void;
    press: Prefs["press"];
    /** They've asked for this piece's turns, so Back goes to trying it. */
    again: boolean;
    /** A square of the scan can still be put right. */
    canFix: boolean;
    onfix(): void;
    onscan(): void;
    ondone(): void;
    onahead(): void;
    onteach(): void;
    onnext(): void;
    onback(): void;
    onround(move: "y" | "y'"): void;
    onagain(): void;
  }
  let { goal, method, j, task, trying, toHold, theirs, own, behindIt, ahead, canTeach, said, part, note, good, demo, legs, checking, checked, nudge = $bindable(), pieces, tryIt, oncheck, onreveal, ondiffers, onredo, onownway, press, again, canFix, onfix, onscan, ondone, onahead, onteach, onnext, onback, onround, onagain }: Props = $props();
  const now = $derived(trying && task ? { title: task.title, why: (own && task.blind) || task.say } : said);
  const how = $derived(trying && task && part?.stage ? stepsFor(stagesOf(method)[part.stage - 1]!, task, own) : undefined);
  /** Learning, the turn to make is the headline, and what it does goes under it. */
  const turn = $derived(goal === "learn" && !trying && !toHold && !j.planning ? j.next : undefined);
  /** What to look out for, unless it's plain on this cube that it doesn't come up. Then there's room for something to try. */
  const plain = $derived(!own && tryIt && task?.pattern && task.find[0] ? SPOTS[spotsOf(j.now, task.find[0])[0]!]!.at[1] === 1 : false);
  const steps = $derived(how && (plain || (note && task?.pattern)) ? { ...how, mind: "" } : how);
  const leg = $derived(trying && !ahead ? legs[0] : undefined);
  const label = $derived(press === "all" ? (theirs ? "I've done these" : "Do this part") : press === "1" ? (theirs ? "I've done it" : "Next turn") : theirs ? `I've done ${press}` : `Next ${press} turns`);
</script>

{#if checking}
  <div class="words">
    <Progress learning {method} name={checking.stage} over={false} phase={2} {pieces} />
    <h3>{checking.differs ? "Yours came out another way" : "Yours should look like this"}</h3>
    <p>{checking.differs ? "If your piece is home and nothing you'd finished has moved, your way works just as well." : checked < checking.leg.moves.length ? "Watch the turns." : "Compare the sides you can see."}</p>
  </div>
  <Turns moves={checking.leg.moves} made={checked} over={checked >= checking.leg.moves.length} />
  <div class="ways">
    {#if checking.differs}
      <button class="main" onclick={onredo}>Undo it and follow these turns</button>
      <div class="ways row small"><button class="quiet" onclick={onownway}>The piece is home</button><button class="quiet" onclick={onscan}>Scan mine</button></div>
    {:else}
      <div class="ways pair">
        <button class="main" disabled={checked < checking.leg.moves.length} onclick={oncheck}>It matches<kbd>space</kbd></button>
        <button class="plain" disabled={checked < checking.leg.moves.length} onclick={ondiffers}>Mine's different</button>
      </div>
    {/if}
  </div>
{:else}
<div class="words">
  {#if !toHold && (goal === "learn" || !j.done)}<Progress learning={goal === "learn"} {method} stage={part?.stage} over={j.done || j.solved} at={j.spot.part + 1} of={j.parts.length} phase={trying ? (legs.length ? 2 : 3) : 1} {pieces} />{/if}
  {#key turn ? j.at : now.title}<h3>{turn ? sayOn(turn, j.now) : now.title}</h3>{/key}
  {#if note && !j.solved && !(own && good)}<p class="note" class:good>{note}</p>{/if}
  {#if steps}<Steps how={steps} on={leg?.step} />{#if leg}{#if nudge || leg.ask}<p class="ask">{nudge ? leg.hint : leg.ask}</p>{/if}{:else if tryIt && (plain || !task?.pattern)}<p class="tip try">Try this: {tryIt[0]!.toLowerCase()}{tryIt.slice(1)}</p>{/if}{:else}<p>{#if turn}<b>{isWhole(turn) ? "Keep hold of all of it." : `${now.title}.`}</b>{" "}{/if}{j.planning ? "Working it out…" : now.why}</p>{/if}
</div>
{#if leg && theirs}
  {#if leg.step === 2 && task?.pattern}<Turns moves={parseMoves(task.pattern)} />{/if}
  <div class="ways">
    <div class="ways pair">
      <button class="main" onclick={oncheck}>{leg.moves.every(isWhole) ? "I'm holding it" : "Done, check it"}<kbd>space</kbd></button>
      <button class="plain" onclick={onreveal}>Show the turns</button>
    </div>
    <div class="ways row small">
      <button class="quiet" onclick={() => (nudge = !nudge)}>{nudge ? "Hide the hint" : "Give me a hint"}</button>
      <button class="quiet" onclick={ondone}>I did the whole piece</button>
    </div>
  </div>
{:else if trying && task}
  {#if task.pattern && !(own && task.blind)}<Turns moves={parseMoves(task.pattern)} />{/if}
  <div class="ways">
    <div class="ways pair">
      {#if theirs}<button class="main" onclick={ondone}>Done, what's next?</button>{/if}
      <button class="plain" onclick={onreveal} title={own ? "Looks at your cube again, then gives the turns" : ""}>{own ? "I'm stuck" : "Show me the turns"}</button>
    </div>
    <div class="ways row small" class:solo={own}>
      {#if own}<span class="tip">The picture is how it should end up.</span>{/if}
      {#if !own}<button class="quiet" onclick={onahead}>{ahead ? "Back to my cube" : "See the goal"}</button>{/if}
      {#if leg}<button class="quiet" onclick={() => (nudge = !nudge)}>{nudge ? "Hide the hint" : "Give me a hint"}</button>{/if}
      {#if canTeach}<button class="quiet" onclick={onteach}>How it works</button>{/if}
    </div>
    {#if !theirs}<div class="ways row round"><button class="plain" onclick={() => onround("y'")}>Left side to front</button><button class="plain" onclick={() => onround("y")}>Right side to front</button></div>{/if}
    {#if !own && !ahead && (behindIt || !theirs)}<p class="tip">{behindIt ? `It's round the back: drag ${theirs ? "" : "beside "}the cube to look.` : "Drag a side of the cube to turn it."}</p>{/if}
  </div>
{:else}
  {#if part && !toHold && !j.solved}<Turns moves={part.moves} made={j.done ? part.moves.length : j.spot.made} next={turn ? undefined : j.next} cube={j.now} over={j.done} />{/if}
  {#if goal !== "play"}
    <div class="ways">
      <div class="ways row go">
        <button class="plain back" disabled={!j.canBack && !(theirs && (!toHold || again))} onclick={onback}>Back</button>
        {#if j.done || (j.solved && !j.next && !toHold && !j.planning)}
          <button class="main" onclick={onagain}>{theirs ? "Scan it again" : demo ? "Do it again" : "Another cube"}</button>
        {:else}
          <button class="main" disabled={j.planning} onclick={onnext}>{toHold ? "I'm holding it" : label}<kbd>space</kbd></button>
        {/if}
      </div>
      {#if theirs && turn}<p class="tip">Turn yours, then press. Or turn this one the same way.</p>{/if}
      {#if toHold}<div class="ways row small"><button class="quiet" onclick={onscan}>Scan again</button>{#if canFix}<button class="quiet" onclick={onfix}>A square is wrong</button>{/if}</div>{/if}
    </div>
  {/if}
{/if}
{/if}

<style>
  .ask { margin-top: 10px; font-weight: 600; color: var(--exa-text); }
  .try { margin-top: 10px; text-align: left; }
</style>
