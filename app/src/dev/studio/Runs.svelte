<script lang="ts">
  import { onMount } from "svelte";
  import { lessons } from "../script.ts";
  import { modelName, type KitSummary } from "./api.ts";
  import { catalog, questionOf, readRuns, runs as group, sheetUrl, when, type RunReport } from "./catalog.ts";
  import LessonStage from "./LessonStage.svelte";
  import { lessonPage } from "./showcase.ts";

  /**
   * Fresh generations, apart from everything else: each coverage run (scripts/coverage.mjs,
   * by TAG) with a contact sheet per lesson, newest first. Earlier runs are one click away.
   */
  let {
    theme,
    kits,
    run = $bindable(),
    item = $bindable(),
    onreview,
  }: { theme: string; kits: KitSummary[]; run: string | undefined; item: string | undefined; onreview: (kit: string, lesson?: string) => void } = $props();

  let version = $state(0);
  let reports = $state<RunReport[]>([]);
  let earlier = $state(false);
  onMount(() => {
    const bump = () => version++;
    window.addEventListener("exa:lessons", bump);
    const load = () => readRuns().then((r) => (reports = r)).catch(() => {});
    void load();
    const timer = setInterval(load, 10000);
    return () => (window.removeEventListener("exa:lessons", bump), clearInterval(timer));
  });

  const all = $derived((void version, group(catalog(), reports)));
  const current = $derived(all.filter((r) => r.current));
  const past = $derived(all.filter((r) => !r.current));
  const showEarlier = $derived(earlier || (!!run && past.some((r) => r.tag === run)));
  const selected = $derived(all.find((r) => r.tag === run) ?? current[0] ?? (showEarlier ? past[0] : undefined));
  const lesson = $derived(item && item in lessons ? selected?.lessons.find((l) => l.name === item) : undefined);
  const modelOf = (r: (typeof all)[number]) => r.lessons.find((l) => l.model)?.model ?? (r.report?.requestedModel ? modelName({ model: r.report.requestedModel }) : "");
  const done = (r: (typeof all)[number]) => (r.report ? `${r.lessons.length} of ${Math.max(r.report.expected, r.lessons.length)}` : `${r.lessons.length}`);
  const where = (l: { domain?: string; kit?: string }) => [l.domain, l.kit && l.kit.toLowerCase() !== l.domain?.toLowerCase() ? `${l.kit} kit` : ""].filter(Boolean).join(" · ");
  let failed = $state<Record<string, boolean>>({});
</script>

<div class="runs" class:picked={!!lesson}>
  <nav class="list" aria-label="Coverage runs">
    <header>
      <h2>Fresh runs</h2>
      <p>Lessons clean agents wrote for the coverage questions, one run per tag.</p>
    </header>
    {#if current.length}
      <ul>
        {#each current as r (r.tag)}
          <li>
            <button class="run" class:on={selected?.tag === r.tag} aria-current={selected?.tag === r.tag ? "true" : undefined} onclick={() => ((run = r.tag), (item = undefined))}>
              <span class="tag-name">{r.tag}</span>
              <span class="facts"><span>{done(r)} lessons</span>{#if modelOf(r)}<span>{modelOf(r)}</span>{/if}<span>{when(r.at)}</span></span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty-runs">
        <p><strong>No fresh runs yet.</strong></p>
        <p>Start one with a new tag, for example</p>
        <code>TAG=wow1 node scripts/coverage.mjs</code>
        <p>It shows here as it saves.</p>
      </div>
    {/if}

    {#if past.length}
      <button class="toggle" aria-expanded={showEarlier} onclick={() => (earlier = !showEarlier)}>
        {showEarlier ? "Hide" : "Show"} earlier runs <span class="num">{past.length}</span>
      </button>
      {#if showEarlier}
        <ul class="past">
          {#each past as r (r.tag)}
            <li>
              <button class="run" class:on={selected?.tag === r.tag} onclick={() => ((run = r.tag), (item = undefined))}>
                <span class="tag-name">{r.tag}</span>
                <span class="facts"><span>{done(r)} lessons</span>{#if modelOf(r)}<span>{modelOf(r)}</span>{/if}<span>{when(r.at)}</span></span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </nav>

  <div class="main">
    {#if lesson && selected}
      {#key lesson.name}
        <LessonStage page={lessonPage(lesson.name, theme)} title={lesson.title}>
          {#snippet eyebrow()}
            <button class="back" onclick={() => (item = undefined)}>← {selected.tag}</button>
            <span>{where(lesson)}</span>
            {#if lesson.model}<span>· {lesson.model}</span>{/if}
            <span>· {lesson.steps} steps</span>
          {/snippet}
          {#snippet detail()}Asked: “{lesson.question}”{/snippet}
          {#snippet actions()}
            {#if lesson.kit && kits.some((k) => k.id === lesson.kit)}<button class="plain" onclick={() => onreview(lesson.kit!, lesson.name)}>Review notes</button>{/if}
          {/snippet}
        </LessonStage>
      {/key}
    {:else if selected}
      <header class="head">
        <div>
          <h2>{selected.tag}</h2>
          <p class="facts big">
            <span>{done(selected)} lessons</span>
            {#if modelOf(selected)}<span>{modelOf(selected)}</span>{/if}
            {#if selected.report?.provider && selected.report.provider !== "claude"}<span>{selected.report.provider}</span>{/if}
            <span>{when(selected.at)}</span>
            {#if selected.report?.stale}<span title="The kits, server or guide changed after this run; rerun it to measure them">made with earlier inputs</span>{/if}
            {#if !selected.report}<span>no report yet: still running, or stopped early</span>{/if}
          </p>
        </div>
      </header>
      <ul class="grid">
        {#each selected.lessons as l (l.name)}
          <li>
            <button class="card" onclick={() => ((run = selected.tag), (item = l.name))}>
              <span class="thumb">
                {#if l.qid && !failed[l.name]}
                  <img src={sheetUrl(selected.tag, l.qid)} alt="" onerror={() => (failed[l.name] = true)} />
                {:else}
                  <span class="nothumb">{l.steps} steps</span>
                {/if}
              </span>
              <span class="body">
                <span class="meta">{where(l)}</span>
                <span class="title">{l.title}</span>
                <span class="q">“{l.question}”</span>
              </span>
            </button>
          </li>
        {/each}
        {#each selected.missing as m (m.id)}
          <li>
            <div class="card miss">
              <span class="thumb"><span class="nothumb">No lesson</span></span>
              <span class="body">
                <span class="meta">{questionOf(m.id)?.domain ?? m.id}</span>
                <span class="title">{questionOf(m.id)?.question ?? m.id}</span>
                <span class="q">{m.error}</span>
              </span>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="hint">Pick a run to see its lessons.</p>
    {/if}
  </div>
</div>

<style>
  .runs { height: 100%; min-height: 0; display: grid; grid-template-columns: 300px minmax(0, 1fr); }
  .list { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 12px; padding: 22px 14px 24px 24px; border-right: 1px solid var(--exa-rule); }
  .list header { padding: 0 10px; }
  h2 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.015em; }
  .list header p { margin: 4px 0 0; font-size: 12.5px; line-height: 1.45; color: var(--exa-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .run { position: relative; width: 100%; display: grid; gap: 2px; padding: 9px 10px; border: 0; border-radius: 10px; background: none; color: var(--exa-text); font: inherit; text-align: left; cursor: pointer; }
  .run:hover { background: var(--exa-hover); }
  .run.on { background: var(--exa-accent-soft); }
  .run:focus-visible, .toggle:focus-visible, .card:focus-visible, .back:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .tag-name { font-size: 14px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .facts { display: flex; flex-wrap: wrap; gap: 0 10px; font-size: 11.5px; color: var(--exa-muted); }
  .facts.big { margin: 4px 0 0; font-size: 13px; }
  .toggle { align-self: start; margin: 4px 10px 0; padding: 0; border: 0; background: none; color: var(--exa-muted); font: inherit; font-size: 12.5px; cursor: pointer; }
  .toggle:hover { color: var(--exa-text); }
  .num { font-variant-numeric: tabular-nums; opacity: 0.7; }
  .past .tag-name { font-weight: 550; color: var(--exa-body); }
  .empty-runs { margin: 0 10px; padding: 14px; border-radius: 12px; background: var(--exa-stock); font-size: 12.5px; color: var(--exa-muted); line-height: 1.45; }
  .empty-runs p { margin: 0 0 6px; }
  .empty-runs p:last-child { margin: 6px 0 0; }
  .empty-runs strong { color: var(--exa-text); font-size: 13.5px; }
  code { display: block; padding: 6px 8px; border-radius: 7px; background: var(--exa-surface); color: var(--exa-text); font-size: 11.5px; overflow-x: auto; white-space: nowrap; }

  .main { min-width: 0; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 18px; padding: 22px 24px 28px; }
  .main > :global(.stage) { flex: 1; }
  .head p { color: var(--exa-muted); }
  .grid { grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
  .card { width: 100%; height: 100%; box-sizing: border-box; display: flex; flex-direction: column; padding: 0; border: 0; border-radius: 14px; overflow: hidden; background: var(--exa-surface); color: var(--exa-text); font: inherit; text-align: left; cursor: pointer; box-shadow: inset 0 0 0 1px var(--exa-rule); transition: box-shadow 0.15s, translate 0.15s; }
  button.card:hover { box-shadow: inset 0 0 0 1px var(--exa-axis), 0 6px 20px rgba(0, 0, 0, 0.08); translate: 0 -1px; }
  /* The contact sheet is two steps across: show its first step, the size of one window. */
  .thumb { position: relative; aspect-ratio: 446 / 316; display: grid; place-items: center; overflow: hidden; background: var(--exa-stock); border-bottom: 1px solid var(--exa-rule); }
  .thumb img { position: absolute; top: 0; left: 0; width: 200%; height: auto; display: block; }
  .nothumb { font-size: 12px; color: var(--exa-muted); }
  .body { display: grid; gap: 3px; padding: 11px 13px 13px; }
  .meta { font-size: 11.5px; color: var(--exa-muted); }
  .title { font-size: 14px; font-weight: 650; line-height: 1.3; }
  .q { font-size: 12.5px; color: var(--exa-body); line-height: 1.4; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .miss { cursor: default; opacity: 0.75; }
  .miss .q { color: var(--exa-warn); }
  .back { padding: 0; border: 0; background: none; color: var(--exa-accent); font: inherit; font-size: 12.5px; cursor: pointer; }
  .plain { padding: 6px 10px; border: 0; border-radius: 8px; background: none; color: var(--exa-accent); font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
  .plain:hover { background: var(--exa-accent-soft); }
  .hint { margin: auto; color: var(--exa-muted); }

  @media (max-width: 860px) {
    .runs { display: block; height: auto; }
    .list { padding: 16px; border: 0; border-bottom: 1px solid var(--exa-rule); overflow: visible; }
    .main { padding: 16px; overflow: visible; }
    .runs.picked .list { display: none; }
    .grid { grid-template-columns: minmax(0, 1fr); }
  }
</style>
