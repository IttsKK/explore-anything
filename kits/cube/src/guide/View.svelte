<script lang="ts">
  import type { ComponentProps } from "@explore/kit-core";
  import { onMount, untrack } from "svelte";
  import { applyMoves, inverse, isSolved, problem, SOLVED, UNKNOWN, type Cube } from "../model/cube.ts";
  import { stagesOf } from "../model/learn.ts";
  import { explain, lookAt } from "../model/explain.ts";
  import { lookFor } from "../model/looks.ts";
  import { tally } from "../model/tally.ts";
  import { reached, spotsOf } from "../model/task.ts";
  import { lessonFor } from "../model/teach.ts";
  import { notThat } from "../model/words.ts";
  import type { Evidence } from "../scan/evidence.ts";
  import { forgetCube, lastCube, prefs, saveCube, savePrefs, type Prefs } from "../stage/look.ts";
  import { Tape } from "../scan/tape.svelte.ts";
  import type { Stage } from "../stage/stage.ts";
  import "./guide.css";
  import { Attempt, MS } from "./attempt.svelte.ts";
  import Doing from "./Doing.svelte";
  import { keyed } from "./keys.ts";
  import Tools from "./Tools.svelte";
  import Getting from "./Getting.svelte";
  import Before from "./Before.svelte";
  import { aimOf, endOf, gateOf, givenStart, facing, holding, holdOf, knownAs, placeOf, planOf, practiceCube } from "./goal.ts";
  import { Journey } from "./journey.svelte.ts";
  import Lesson from "./Lesson.svelte";
  import Pick from "./Pick.svelte";
  import Progress from "./Progress.svelte";
  import { mountStage } from "./mount.ts";
  import type { GuideState } from "./spec.ts";
  import { Teaching } from "./teaching.svelte.ts";
  import { headStart, tell } from "./tell.ts";

  let { state: s, ctx }: ComponentProps<GuideState, object> = $props();

  let root: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let w = $state(0);
  let h = $state(0);
  let cw = $state(0);
  let ch = $state(0);
  const wide = $derived((w >= 600 && w > h * 1.12) || (w >= 420 && w > h * 1.35));
  const short = $derived(h < 400);
  const j = new Journey();
  let stage = $state.raw<Stage | undefined>();
  let dead = $state(false);

  // Where things are: getting a cube (asking which, scanning it, settling a square, or by hand), or on the way.
  let mode = $state<"ask" | "scan" | "square" | "paint" | "go">("ask");
  let getting = $state<ReturnType<typeof Getting> | undefined>();
  /** Theirs, so the first thing is to hold it the right way. */
  let theirs = $state(false);
  let toHold = $state(false);
  let taken = $state(0); // cubes taken, so the same one again starts over too
  /** They asked while their cube was out of step, so the turns come as soon as it's been seen. */
  let wanting = false;
  /** What the camera saw, so a square it got wrong can still be put right. */
  let evidence = $state.raw<Evidence | undefined>();
  const lesson = new Teaching(() => [...(s.led ?? []), ...(s.know ?? [])], (led) => keep({ led }));
  const a = new Attempt({ j, stage: () => stage, theirs: () => theirs, state: () => s, keep: (patch, summary) => keep(patch, summary) });
  let pref = $state<Prefs>(prefs());
  const settings = (p: Partial<Prefs>) => { pref = { ...pref, ...p }; savePrefs(pref); };

  const goal = $derived(s.goal);
  const wanted = $derived(planOf(s));
  /** They've done a piece their own way, so where their cube is now isn't known. Each task still says what to aim for. */
  const own = $derived(s.own && s.of === wanted);
  /** Working on a piece, with its turns still to come. */
  const learning = $derived(goal === "learn" && !toHold && !j.planning && !j.done && Boolean(a.task));
  /** Doing one their own way, with only what it should end up like to go by. */
  const trying = $derived(learning && own);
  /** What there is to see and pick here, before the turns for it. */
  const look = $derived(learning && !own && pref.help === "try" && a.stage && j.parts[j.spot.part]?.task === a.task ? lookFor(a.stage, j.now, j.parts[j.spot.part]!, j.spot.made) : undefined);
  let walk = $state(false); // They'd rather go the long way.
  const gate = $derived(theirs && !walk && !own && !j.planning && !j.done ? gateOf(s, j.parts, j.at, a.stage) : undefined);
  const stageName = $derived(goal === "learn" ? (stagesOf(s.method)[(j.parts[j.spot.part]?.stage ?? 0) - 1] ?? "") : "");
  /** How this stage works comes before anything else in it, so nothing else shows first. */
  const due = $derived(learning && !gate && s.basics && mode === "go" && !lesson.on && stageName && !lesson.knows(stageName) && lessonFor(stageName).length ? stageName : "");
  const picking = $derived(!due && look && a.open(j.now, j.at) ? look : undefined);
  const passGate = () => { if (gate!.to === "scan") scan(); else { const on = givenStart({ ...s, start: "solved", cube: "", of: "" })!; theirs = false; forget(); toHold = false; evidence = undefined; keep({ cube: on, at: 0 }, "Took the one on screen for it"); } };
  const forget = () => { walk = false; a.forget(); j.forget(); };
  const begin = $derived(givenStart(s));
  /** Saves the learner's place, with the plan it belongs to. */
  const keep = (patch: Partial<GuideState>, summary?: string) => ctx.change({ ...(s.of === wanted ? {} : { cube: "", at: 0, own: false }), ...patch, of: planOf({ ...s, ...patch }) }, summary);
  let was = "";

  $effect(() => {
    const [from, at, plan] = [begin, placeOf(s).at, wanted];
    untrack(() => {
      // Another step's plan: nothing carries over but the learner's own cube.
      if (was && plan !== was && s.of !== plan) { theirs = false; toHold = false; a.note = ""; evidence = undefined; if (lesson.on) lesson.end(stage, false); forget(); }
      was = plan;
      if (from) { mode = "go"; if (s.own && s.of === plan) theirs = true; void j.follow(s, from, at); return; }
      if (s.start === "scrambled") { keep({ cube: practiceCube(s), at: 0 }); return; }
      const last = lastCube();
      // Their cube from the step before, unless there's nothing left to do on it.
      if (last && !problem(last) && !(isSolved(last) && (s.goal === "learn" || s.goal === "solve"))) { theirs = true; toHold = true; keep({ cube: holding(last, holdOf(s)), at: 0 }); return; }
      if (mode === "go") mode = "ask";
      void j.follow(s, "", 0);
    });
  });

  // The picture follows whatever the state says, unless it's in the middle of a turn that leads there.
  $effect(() => {
    const cube = lesson.on ? undefined : mode === "go" ? (trying ? aimOf(j, a.task!) : j.now) : mode === "ask" ? UNKNOWN : undefined;
    if (!stage || cube === undefined || a.moving) return;
    if (cube && stage.shown !== cube) untrack(() => stage!.set(cube, true));
    if (mode === "go" && !lesson.on) stage.face(...facing(cube, trying ? a.task : undefined));
  });
  $effect(() => {
    if (!stage) return; // With a real cube in hand, the one here only takes the turn that's waiting.
    stage.turnable = mode === "go" && !lesson.on && !own && !a.moving && (!theirs || goal === "play" || Boolean(j.next && !toHold && !picking && !j.planning));
    stage.front = mode === "go" && !trying;
    stage.loose = mode === "paint" || mode === "square";
    if (lesson.on) return;
    stage.point(mode === "go" && !a.moving && !toHold && !trying && !picking && !j.planning ? j.next : undefined);
    // While a square is being asked about, what's lit up is the question's.
    if (a.moving || mode === "square") return;
    stage.ask(mode === "go" && picking && a.helped(j.now, j.at) ? picking.tell : []);
    stage.find(mode === "go" && learning && !own && j.now ? picking?.find ?? a.task!.find.flatMap((f) => spotsOf(j.now, f)) : []);
  });
  /** A piece that doesn't show from the front: the picture goes round to it, then comes back to how they hold theirs. */
  const hidden = $derived(picking && !lesson.on && !a.moving ? a.task!.find.find((f) => spotsOf(j.now, f).every((i) => i >= 27)) : undefined);
  $effect(() => {
    if (!stage || !hidden) return;
    const { under, round } = lookAt(spotsOf(j.now, hidden));
    const [go, back] = [setTimeout(() => stage!.face(under ? "under" : "home", round), 500), setTimeout(() => stage!.face("home"), 3800)];
    return () => { clearTimeout(go); clearTimeout(back); stage!.face("home"); };
  });
  $effect(() => {
    void taken;
    const [now, planning, coming] = [j.now, j.planning, j.parts.slice(j.spot.part).find((p) => p.task)?.task];
    untrack(() => {
      if (planning || !now || problem(now)) return;
      if (a.task && !reached(now, a.task) && j.parts.some((p) => p.task === a.task)) return;
      // Home a turn before the pattern ends: the last turn still belongs to this piece.
      if (a.task && a.task === coming) return;
      if (a.task && reached(now, a.task)) { a.note = `${a.task.title}: done.`; a.good = true; }
      a.task = coming;
      const at = j.parts.slice(j.spot.part).find((p) => p.task === coming)?.stage;
      a.stage = goal === "learn" && at ? (stagesOf(s.method)[at - 1] ?? "") : "";
    });
  });
  $effect(() => {
    if (due && stage && !a.moving) untrack(teach);
  });
  const teach = () => { a.note = ""; lesson.start(stageName, stage, own ? undefined : j.now); };
  $effect(() => { if (cw && ch) stage?.size(cw, ch); });

  $effect(() => {
    const [go, part] = [mode === "go", j.parts[j.spot.part]];
    const out = { ready: go ? 1 : 0, scanned: theirs ? 1 : 0, stage: part?.stage ?? (goal === "learn" && j.solved ? stagesOf(s.method).length : null), turns: j.at, left: go && !j.planning ? j.turns.length - j.at : null, solved: j.solved ? 1 : 0, done: j.done ? 1 : 0 };
    untrack(() => ctx.publish(out));
  });

  let queued = 0;
  /** Makes the next turns of the plan, stopping where a part ends so its reason is read. */
  async function forward() {
    if (lesson.on) { if (lesson.last) lesson.end(stage); else void lesson.show(lesson.i + 1, stage); return; }
    if (gate) { passGate(); return; }
    if (toHold) { toHold = false; return; }
    if (trying || picking) return; // What they say or pick is what moves these on.
    if (!stage || mode !== "go" || j.planning) return;
    if (a.moving) { queued++; stage.hurry(); return; }
    if (!j.next) return;
    a.note = "";
    a.moving = true;
    do {
      queued = Math.max(0, queued - 1);
      const n = Math.min(j.leftInPart, pref.press === "all" ? 99 : Number(pref.press));
      for (let i = 0; i < n && j.next && !picking && !due; i++) { // Never past something there is to pick.
        const part = j.parts[j.spot.part]!;
        const last = j.spot.made === part.moves.length - 1;
        await stage.turn(j.next, MS[pref.speed]);
        a.settle(j.at + 1, last ? `Finished "${part.title}"${j.at + 1 >= j.turns.length ? ": that was the last part" : ""}` : undefined);
      }
    } while (queued && j.next && !picking && !due);
    queued = 0;
    a.moving = false;
  }
  async function back() {
    if (lesson.on) {
      if (lesson.i) void lesson.show(lesson.i - 1, stage);
      else if (theirs) { lesson.end(stage, false); toHold = !lesson.knows(stageName); }
      return;
    }
    if (!stage || a.moving || mode !== "go" || own) return;
    if (a.reopen()) return;
    const to = j.back();
    if (!to) { if (theirs && !toHold) toHold = true; return; }
    a.note = "";
    a.moving = true;
    await stage.turn(to.move, Math.min(320, MS[pref.speed]));
    if (to.cube === j.cube) a.settle(to.at); else { keep({ cube: to.cube, at: to.at }); await j.follow(s, to.cube, to.at); }
    a.moving = false;
  }
  /** They say this one's done, and how they did it is their business: on to the next, with no need to look. */
  function finished() {
    if (!a.task) return;
    forgetCube(); a.note = "";
    evidence = undefined;
    const at = (j.at = endOf(j, a.task));
    keep({ at, own: true }, `Says they did "${a.task.title}" on their own`);
    if (j.done) stage?.celebrate();
  }
  /** A layer turned by hand on screen. */
  function byHand(move: string) {
    toHold = false;
    if (move === j.next) { a.note = ""; a.settle(j.at + 1); return; }
    if (j.next === `${move[0]}2`) { /* Half of a half turn: the rest follows. */ a.note = ""; a.moving = true; void stage!.turn(move, 240).then(() => { a.settle(j.at + 1); a.moving = false; }); return; }
    const planned = j.parts.length > 0;
    if (goal !== "play" && planned && (theirs || (goal !== "learn" && goal !== "solve"))) {
      a.good = false; a.note = j.next ? notThat(j.next, j.now) : "That was the last turn.";
      a.moving = true;
      void stage!.turn(inverse([move])[0]!, 240).then(() => { a.moving = false; });
      return;
    }
    const to = j.stray(move);
    if (planned && !j.done && !picking) { a.good = false; a.note = "That wasn't the next turn, so here's a new way from where you are now."; }
    if (picking) a.note = "";
    keep(to);
    if (theirs) saveCube(to.cube);
  }

  const tape = new Tape(), mixed = $derived(goal === "learn" || goal === "solve");
  const scan = () => { if (lesson.on) lesson.end(stage, false); a.note = ""; getting?.scan(); };
  function use(cube: Cube, how: string, saw?: Evidence) {
    const held = holding(cube, holdOf(s));
    const stuck = wanting;
    theirs = true; a.note = ""; a.good = false; evidence = saw;
    toHold = !(mixed && isSolved(held));
    forget();
    wanting = false; taken++; saveCube(held); tape.note({ used: cube, how });
    mode = "go"; stage?.set(held, true);
    keep({ cube: held, at: 0, own: false, ...(stuck ? {} : { alone: 0 }) }, `${how}: ${holding(cube, { top: "U", front: "F" })}`);
  }
  function practice() {
    theirs = false; toHold = false; a.note = ""; evidence = undefined;
    forget(); mode = "go"; keep({ cube: practiceCube(s), at: 0, own: false, alone: 0 }, "Took a practice cube");
  }

  onMount(() => mountStage(canvas, { onturn: byHand, ontap: (i) => getting?.tap(i) }, (made) => { made.size(cw, ch); stage = made; }, () => { dead = true; }));

  function keydown(e: KeyboardEvent) {
    const to = mode === "go" ? keyed(e, root) : undefined;
    if (!to) return;
    e.preventDefault(); if (e.key === " ") e.stopPropagation();
    if (!e.repeat || !a.moving) void (to === "on" ? forward() : back());
  }

  const part = $derived(j.parts[Math.min(j.spot.part, j.parts.length - 1)]);
  const said = $derived(tell({ goal, why: s.why, holding: toHold ? j.cube : undefined, done: j.done, solved: j.solved, part, own, alone: s.alone, ahead: toHold && goal === "learn" && theirs && !s.know?.length ? headStart(j.cube) : "", turn: learning && a.task && j.next ? (explain(j.now, j.next, a.task, part?.stage) ?? (part?.look && !own ? "" : undefined)) : undefined }));
  /** A cube the lesson gave: finished, it runs again from where it began. */
  const demo = $derived(!theirs && s.start !== "mine" && s.start !== "scrambled" && j.parts.length > 0);
  const again = () => { a.note = ""; keep({ at: 0 }, "Started it again"); };
  /** Another way to a solved cube, from where theirs is now. */
  function other(patch: Partial<GuideState>, summary: string) {
    forget(); a.note = "";
    if (patch.goal) toHold = false;
    keep({ ...patch, cube: j.now, at: 0 }, summary);
  }
</script>

<svelte:window onkeydowncapture={keydown} />

<div class="cube-guide {mode}" class:wide class:short bind:this={root} bind:clientWidth={w} bind:clientHeight={h}>
  <div class="picture">
    <div class="model" bind:clientWidth={cw} bind:clientHeight={ch}>
      <canvas bind:this={canvas} aria-label="A 3D Rubik's Cube"></canvas>
    </div>
    {#if dead}<p class="dead">This window can't draw in 3D.</p>{/if}
  </div>

  <Tools {tape} {ctx} keep={mode !== "go" || toHold} going={mode === "go" && !lesson.on} scan={theirs ? "Scan again" : s.start === "mine" || s.start === "scrambled" ? "Use my cube" : ""} {pref} way={goal === "learn" || goal === "solve" ? goal : undefined} method={s.method} onscan={scan} onpref={settings}
    onway={(goal) => other({ goal }, goal === "solve" ? "Switched to the fewest turns" : "Switched to learning the method")} onmethod={(method) => other({ method }, method === "pairs" ? "Switched to F2L pairs" : "Switched to one piece at a time")} />

  <Getting bind:this={getting} bind:mode {stage} {tape} hold={holdOf(s)} {mixed} first={knownAs(s)} begun={Boolean(begin)} onuse={use} onpractice={practice} onleave={() => { wanting = false; mode = "go"; }} />
  {#if mode === "go"}
    <div class="side" class:steady={goal === "learn"}>
      {#if lesson.on}
        <Lesson t={lesson} method={s.method} then={a.task ? `${a.task.title[0]!.toLowerCase()}${a.task.title.slice(1)}` : ""} {theirs} leaves={theirs} onnext={forward} onback={back} onskip={() => lesson.end(stage)} onagain={() => lesson.show(lesson.i, stage)} onmine={scan} pieces={!lesson.example && j.now ? tally(j.now, lesson.stage) : undefined} />
      {:else if gate}
        <Before {gate} onmain={passGate} onother={() => (walk = true)} />
      {:else if picking}
        <Pick title={a.task!.title} look={picking} wrong={a.wrong(j.now, j.at)} helped={a.helped(j.now, j.at)} trying={a.trying} note={a.note} good={a.good} {theirs} onpick={(id) => void a.pick(picking!, id)} onhelp={() => a.ask(picking!)} onteach={teach} ondone={finished}><Progress learning method={s.method} name={a.stage} over={false} pieces={tally(j.now, a.stage)} /></Pick>
      {:else}
        <Doing {goal} method={s.method} {j} task={a.task} {trying} {toHold} {theirs} canTeach={lessonFor(stageName).length > 0} {said} {part} note={a.note} good={a.good} {demo} pieces={goal === "learn" && j.now ? tally(j.now, stageName) : undefined} press={pref.press} canFix={theirs && Boolean(evidence) && j.at === 0}
          onfix={() => getting?.fix(evidence!)} onscan={scan} ondone={finished} onreveal={() => { wanting = true; getting?.scan(); }} onteach={teach} onnext={forward} onback={back} onagain={theirs ? scan : demo ? again : practice} />
      {/if}
    </div>
  {/if}
</div>
