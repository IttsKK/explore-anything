<script lang="ts">
  import { onMount } from "svelte";
  import { lessons } from "../script.ts";
  import { FRESH_DONE, modelName, readFresh, type FreshRun } from "./api.ts";
  import AskBox from "./AskBox.svelte";
  import LessonStage from "./LessonStage.svelte";
  import { catalog, when } from "./catalog.ts";
  import { kitOf, lessonPage, SHOWCASE } from "./showcase.ts";

  /**
   * The studio's front page: the best finished lessons, one click each, live on the stage,
   * and a box to ask your own question of a fresh agent.
   */
  let { theme, kits, item = $bindable(), onlibrary, onruns }: { theme: string; kits: string[]; item: string | undefined; onlibrary: () => void; onruns: (tag?: string) => void } = $props();

  const shown = SHOWCASE.filter((s) => s.name in lessons);
  let picks = $state<HTMLElement>();
  // Where the picks scroll sideways (narrow screens), keep the one on stage in view.
  $effect(() => {
    void item;
    picks?.querySelector<HTMLElement>(".on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  let run = $state<FreshRun | null>();
  /** The stage shows the live question, not a showcase. */
  const asking = $derived(item === "ask" && !!run);
  const current = $derived(shown.find((s) => s.name === item) ?? shown[0]);
  // Lesson files change under the studio: count the changes so the recent questions follow.
  let version = $state(0);
  onMount(() => {
    const bump = () => version++;
    window.addEventListener("exa:lessons", bump);
    return () => window.removeEventListener("exa:lessons", bump);
  });
  /** Fresh generations only (catalog.ts), newest first: questions asked here, and the latest runs. */
  const freshAll = $derived((void version, catalog()).filter((e) => e.shelf === "fresh").sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")));
  const recent = $derived(freshAll.filter((e) => !e.run).slice(0, 5));
  const latestRuns = $derived([...new Set(freshAll.map((e) => e.run).filter(Boolean))].slice(0, 3) as string[]);
  const runCount = (tag: string) => freshAll.filter((e) => e.run === tag).length;
  /** A past question picked from the list, shown on the stage. */
  const past = $derived(item && !asking && item !== "ask" && !shown.some((s) => s.name === item) && item in lessons ? item : undefined);

  // Follow the run closely while it's going, and pick up one already going after a reload.
  $effect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (stopped) return;
      run = await readFresh().catch(() => run);
      timer = setTimeout(poll, run && !FRESH_DONE.includes(run.state) ? 1200 : 6000);
    };
    void poll();
    return () => ((stopped = true), clearTimeout(timer));
  });

  // While it teaches, the live window; once saved, the saved lesson replayed.
  const runPage = $derived(!run ? "" : run.state === "saved" && run.name in lessons ? lessonPage(run.name, theme) : run.page ? `${run.page}&theme=${theme}` : "");
  const page = $derived(past ? lessonPage(past, theme) : current ? lessonPage(current.name, theme) : "");
  const busy = $derived(!!run && !FRESH_DONE.includes(run.state));
  const liveTitle = $derived(run?.state === "saved" && run.name in lessons ? lessons[run.name]!.title : (run?.question ?? ""));
  const stageTitle = $derived(past ? lessons[past]!.title : current ? lessons[current.name]!.title : "");
</script>

<div class="showcase">
  <div class="picks" role="tablist" aria-label="Showcase lessons" bind:this={picks}>
    {#each shown as s, i (s.name)}
      <button role="tab" aria-selected={!asking && !past && current?.name === s.name} class:on={!asking && !past && current?.name === s.name} onclick={() => (item = s.name)}>
        <span class="n">{i + 1}</span>
        <span class="text">
          <span class="t">{lessons[s.name]!.title}</span>
          <span class="try">{s.try}</span>
        </span>
      </button>
    {/each}
  </div>

  <div class="main">
    <!-- The live window stays mounted (hidden) while the agent writes, so looking at a showcase
         meanwhile doesn't disconnect it and leave the agent waiting. -->
    {#if run && (asking || busy)}
      {#key `${run.id}:${runPage}`}
        <div class="slot" class:gone={!asking}>
          <LessonStage page={runPage} title={liveTitle} empty={run.state === "failed" ? "The agent didn't finish. Try again, or open Review for the log." : "Opening the window…"}>
            {#snippet eyebrow()}<span class="tag live">Your question</span><span>{modelName(run!)}</span>{/snippet}
            {#snippet detail()}{busy ? "A fresh agent is writing this lesson now. Steps appear as they're written." : run!.state === "saved" ? `Saved. Asked: “${run!.question}”` : `Asked: “${run!.question}”`}{/snippet}
          </LessonStage>
        </div>
      {/key}
    {/if}
    {#if !asking}
      {#key past ?? current?.name}
        <div class="slot">
          <LessonStage {page} title={stageTitle}>
            {#snippet eyebrow()}
              {#if past}<span class="tag">Question asked</span><span>{[modelName({ resolvedModel: lessons[past]!.fresh?.model }), when(lessons[past]!.fresh?.at)].filter(Boolean).join(" · ")}</span>{:else}<span class="tag">Showcase</span>{#if current && kitOf(current.name)}<span>Built with the {kitOf(current.name)} kit</span>{/if}{/if}
            {/snippet}
            {#snippet detail()}
              {#if past}Asked: “{lessons[past]!.fresh?.question}”{:else if current}<strong>Try:</strong> {current.try}{/if}
            {/snippet}
          </LessonStage>
        </div>
      {/key}
    {/if}
  </div>

  <aside class="rail">
    <AskBox bind:run {kits} showing={asking} onstart={() => (item = "ask")} onshow={() => (item = "ask")} />
    {#if latestRuns.length}
      <section class="recent">
        <h3>Fresh runs</h3>
        <ul>
          {#each latestRuns as tag (tag)}
            <li>
              <button onclick={() => onruns(tag)}>
                <span class="rq">{tag}</span>
                <span class="rm">{runCount(tag)} lessons · {when(freshAll.find((e) => e.run === tag)?.at)}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if recent.length}
      <section class="recent">
        <h3>Recently asked</h3>
        <ul>
          {#each recent as e (e.name)}
            <li>
              <button class:on={past === e.name} onclick={() => (item = e.name)}>
                <span class="rq">{e.question}</span>
                <span class="rm">{[e.kit, e.model, when(e.at)].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    <button class="more" onclick={onlibrary}>
      <span><strong>Library</strong> Every example and figure set, searchable, with the archive one click away</span>
      <span aria-hidden="true">→</span>
    </button>
  </aside>
</div>

<style>
  .showcase {
    height: 100%; min-height: 0; box-sizing: border-box; padding: 20px 24px 24px;
    display: grid; grid-template-columns: minmax(0, 1fr) 340px; grid-template-rows: auto minmax(0, 1fr); gap: 20px 28px;
    grid-template-areas: "picks rail" "main rail";
  }
  .picks { grid-area: picks; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  .main { grid-area: main; min-height: 0; display: flex; }
  .slot { flex: 1; min-width: 0; display: flex; }
  .slot > :global(.stage) { flex: 1; }
  .slot.gone { position: absolute; width: 1px; height: 1px; overflow: hidden; visibility: hidden; pointer-events: none; }
  .rail { grid-area: rail; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 16px; padding: 16px; border-radius: 18px; background: var(--exa-stock); align-self: start; }

  .picks button {
    min-width: 0; display: flex; gap: 10px; align-items: flex-start; padding: 12px; border: 0; border-radius: 14px; background: none; color: var(--exa-text);
    font: inherit; text-align: left; cursor: pointer; box-shadow: inset 0 0 0 1px var(--exa-rule); transition: box-shadow 0.15s, background 0.15s;
  }
  .picks button:hover { background: var(--exa-stock); }
  .picks button.on { background: var(--exa-accent-soft); box-shadow: inset 0 0 0 1.5px var(--exa-accent); }
  .picks button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .n { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: var(--exa-stock); color: var(--exa-muted); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .on .n { background: var(--exa-accent); color: #fff; }
  .text { min-width: 0; display: grid; gap: 3px; }
  .t { font-size: 13.5px; font-weight: 650; line-height: 1.25; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .try { font-size: 12px; line-height: 1.35; color: var(--exa-muted); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }

  .tag { padding: 2px 8px; border-radius: 999px; background: var(--exa-stock); color: var(--exa-body); font-weight: 650; font-size: 11.5px; }
  .tag.live { background: var(--exa-accent-soft); color: var(--exa-accent); }

  .recent h3 { margin: 0 0 6px; font-size: 12px; font-weight: 650; letter-spacing: 0.02em; text-transform: uppercase; color: var(--exa-muted); }
  .recent ul { list-style: none; margin: 0 -8px; padding: 0; display: grid; gap: 1px; }
  .recent button { width: 100%; display: grid; gap: 1px; padding: 7px 8px; border: 0; border-radius: 9px; background: none; color: var(--exa-text); font: inherit; text-align: left; cursor: pointer; }
  .recent button:hover { background: var(--exa-hover); }
  .recent button.on { background: var(--exa-accent-soft); }
  .recent button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .rq { font-size: 13px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rm { font-size: 11.5px; color: var(--exa-muted); }
  .more {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border: 0; border-radius: 12px; background: var(--exa-surface);
    box-shadow: inset 0 0 0 1px var(--exa-rule); color: var(--exa-muted); font: inherit; font-size: 12.5px; line-height: 1.4; text-align: left; cursor: pointer;
  }
  .more strong { display: block; color: var(--exa-text); font-size: 13.5px; }
  .more:hover { box-shadow: inset 0 0 0 1px var(--exa-axis); }
  .more:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }

  /* Picks take the whole row above the stage when there's no room for five across. */
  @media (max-width: 1280px) {
    .picks { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(200px, 1fr); overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
    .try { display: none; }
    .picks { mask-image: linear-gradient(90deg, transparent, #000 16px, #000 calc(100% - 24px), transparent); }
  }
  @media (max-width: 960px) {
    .showcase { height: auto; grid-template-columns: minmax(0, 1fr); grid-template-rows: none; grid-template-areas: "picks" "main" "rail"; padding: 16px; gap: 16px; }
    .main { min-height: 520px; }
    .picks { margin: 0 -16px; padding: 0 16px 2px; grid-auto-columns: minmax(180px, 62%); scroll-snap-type: x mandatory; scroll-padding-inline: 16px; }
    .picks button { scroll-snap-align: start; }
  }
  @media (max-width: 620px) {
    .main { min-height: 0; }
  }
</style>
