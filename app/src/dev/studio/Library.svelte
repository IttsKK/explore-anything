<script lang="ts">
  import { onMount } from "svelte";
  import { lessons } from "../script.ts";
  import type { KitSummary } from "./api.ts";
  import { ARCHIVE_LABEL, ARCHIVE_ONE, catalog, when, type ArchiveWhy, type Entry } from "./catalog.ts";
  import LessonStage from "./LessonStage.svelte";
  import { KIND_LABEL, lessonPage } from "./showcase.ts";

  /**
   * The finished work, searchable: the showcase, every shipped example and figure set, and
   * questions asked in the studio since the last clean-up. Older generations, prototypes and
   * regression fixtures sit in the archive: out of the normal view, still one click away,
   * and found by search. Coverage runs have their own view (Runs).
   */
  let {
    theme,
    kits,
    item = $bindable(),
    query = $bindable(""),
    onreview,
  }: { theme: string; kits: KitSummary[]; item: string | undefined; query: string; onreview: (kit: string, lesson?: string) => void } = $props();

  type Filter = "all" | "showcase" | "example" | "figure" | "fresh" | "kits" | "archive";
  const FILTERS: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "showcase", label: "Showcase" },
    { id: "example", label: "Examples" },
    { id: "figure", label: "Figures" },
    { id: "fresh", label: "Fresh" },
    { id: "kits", label: "Kits" },
    { id: "archive", label: "Archive" },
  ];
  const SECTION: Record<string, string> = { showcase: "Showcase", example: "Examples", figure: "Figure sets", fresh: "Fresh questions" };
  const ORDER = ["showcase", "fresh", "example", "figure"] as const;
  const WHY: ArchiveWhy[] = ["run", "question", "prototype", "fixture"];
  const CAP = 10;

  let filter = $state<Filter>("all");
  let open = $state<Record<string, boolean>>({});
  // Lesson files change under the studio: count the changes so the list follows.
  let version = $state(0);
  onMount(() => {
    const bump = () => version++;
    window.addEventListener("exa:lessons", bump);
    return () => window.removeEventListener("exa:lessons", bump);
  });

  // Coverage-run lessons live in Runs; the library's fresh shelf is questions asked here.
  const entries = $derived((void version, catalog()).filter((e) => !(e.shelf === "fresh" && e.run)));
  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
  const hit = (e: Entry) => words.every((w) => e.text.includes(w));
  const sort = (a: Entry, b: Entry) => (b.at ?? "").localeCompare(a.at ?? "") || a.title.localeCompare(b.title);
  const groups = $derived(
    filter === "archive" || filter === "kits"
      ? []
      : ORDER.filter((g) => filter === "all" || filter === g).map((g) => ({ id: g as string, label: SECTION[g]!, items: entries.filter((e) => e.shelf === g && hit(e)).sort(sort) })).filter((g) => g.items.length),
  );
  // The archive: everything when picked, or what a search finds there.
  const archive = $derived(
    filter === "archive" || (filter === "all" && words.length)
      ? WHY.map((w) => ({ id: w as string, label: ARCHIVE_LABEL[w], items: entries.filter((e) => e.shelf === "archive" && e.why === w && hit(e)).sort(sort) })).filter((g) => g.items.length)
      : [],
  );
  const kitMatches = $derived(filter === "all" || filter === "kits" ? kits.filter((k) => words.every((w) => `${k.id} ${k.status.stage}`.includes(w))) : []);
  const count = (f: Filter) => (f === "kits" ? kits.length : entries.filter((e) => (f === "all" ? e.shelf !== "archive" : e.shelf === f)).length);

  // On a wide screen the stage is never empty: it starts on the first lesson listed.
  onMount(() => {
    if (!item && matchMedia("(min-width: 861px)").matches) item = groups[0]?.items[0]?.name;
  });
  const selected = $derived(item && item in lessons ? entries.find((e) => e.name === item) : undefined);
  const label = (e: Entry) => (e.shelf === "showcase" ? "Showcase" : e.shelf === "archive" ? "Archive" : e.shelf === "fresh" ? "Fresh question" : KIND_LABEL[e.kind]);
  let search = $state<HTMLInputElement>();
</script>

<svelte:window onkeydown={(e) => e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA" && (e.preventDefault(), search?.focus())} />

{#snippet row(e: Entry)}
  <li>
    <button class="row" class:on={item === e.name} class:old={e.shelf === "archive"} onclick={() => (item = e.name)}>
      <span class="title">{e.title}</span>
      {#if e.question}<span class="sub">“{e.question}”</span>{/if}
      <span class="facts">
        {#if e.run}<span>{e.run}</span>{:else if !e.question}<span>{e.name}</span>{/if}
        {#if e.kit}<span>{e.kit}</span>{/if}
        {#if e.model}<span>{e.model}</span>{/if}
        {#if e.at}<span>{when(e.at)}</span>{/if}
      </span>
    </button>
  </li>
{/snippet}

{#snippet section(g: { id: string; label: string; items: Entry[] }, capped: boolean)}
  <section>
    <h3>{g.label} <span class="num">{g.items.length}</span></h3>
    <ul>
      {#each capped && !open[g.id] ? g.items.slice(0, CAP) : g.items as e (e.name)}{@render row(e)}{/each}
    </ul>
    {#if capped && !open[g.id] && g.items.length > CAP}
      <button class="all" onclick={() => (open[g.id] = true)}>Show all {g.items.length}</button>
    {/if}
  </section>
{/snippet}

<div class="library" class:picked={!!selected}>
  <div class="list">
    <div class="search">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg>
      <input bind:this={search} bind:value={query} type="search" placeholder="Search lessons, questions and kits" aria-label="Search the library" />
    </div>
    <div class="filters" role="toolbar" aria-label="Show">
      {#each FILTERS as f (f.id)}
        {#if f.id === "all" || f.id === "archive" || count(f.id)}
          <button class:on={filter === f.id} class:quiet={f.id === "archive"} aria-pressed={filter === f.id} onclick={() => (filter = f.id)}>{f.label} <span class="num">{count(f.id)}</span></button>
        {/if}
      {/each}
    </div>

    <div class="scroll">
      {#if filter === "archive"}
        <p class="note">Kept for reference: earlier generations, concept prototypes and the fixtures tests and scripts use. Nothing here is deleted.</p>
      {/if}
      {#each groups as g (g.id)}{@render section(g, filter === "all" && !words.length)}{/each}

      {#if kitMatches.length}
        <section>
          <h3>Kits in development <span class="num">{kitMatches.length}</span></h3>
          <ul class="kits">
            {#each kitMatches as k (k.id)}
              <li>
                <button class="row kit" onclick={() => onreview(k.id)}>
                  <span class="title">{k.id}</span>
                  <span class="facts">
                    <span class="stage {k.status.stage}">{k.status.stage}</span>
                    {#if k.notes.open}<span>{k.notes.open} open</span>{/if}
                    {#if k.notes.fixed}<span>{k.notes.fixed} to check</span>{/if}
                    {#if k.notes.proposed}<span>{k.notes.proposed} proposed</span>{/if}
                  </span>
                  <span class="go" aria-hidden="true">Review →</span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if archive.length}
        <div class="archive">
          {#if filter !== "archive"}<h4>In the archive</h4>{/if}
          {#each archive as g (g.id)}{@render section(g, filter === "archive" && !words.length)}{/each}
        </div>
      {/if}

      {#if !groups.length && !kitMatches.length && !archive.length}
        <p class="none">{words.length ? `Nothing matches “${query}”.` : "Nothing here yet."}</p>
      {/if}
    </div>
  </div>

  <div class="preview">
    {#if selected}
      {#key selected.name}
        <LessonStage page={lessonPage(selected.name, theme)} title={selected.title}>
          {#snippet eyebrow()}
            <button class="back" onclick={() => (item = undefined)}>← Library</button>
            <span class="tag" class:arch={selected.shelf === "archive"}>{label(selected)}</span>
            {#if selected.why}<span>{ARCHIVE_ONE[selected.why]}</span>{/if}
            {#if selected.kit}<span>{selected.kit}</span>{/if}
            {#if selected.model}<span>· {selected.model}</span>{/if}
            {#if selected.at}<span>· {when(selected.at)}</span>{/if}
          {/snippet}
          {#snippet detail()}
            {#if selected.question}Asked: “{selected.question}”{:else}<code>{selected.name}</code>{/if}
          {/snippet}
          {#snippet actions()}
            {#if selected.kit && kits.some((k) => k.id === selected.kit)}
              <button class="plain" onclick={() => onreview(selected.kit!, selected.name)}>Review notes</button>
            {/if}
          {/snippet}
        </LessonStage>
      {/key}
    {:else}
      <div class="hint">
        <p><strong>Pick a lesson to preview it.</strong></p>
        <p>{count("all")} lessons and {kits.length} kits. Press <kbd>/</kbd> to search.</p>
      </div>
    {/if}
  </div>
</div>

<style>
  .library { height: 100%; min-height: 0; display: grid; grid-template-columns: 380px minmax(0, 1fr); }
  .list { min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 20px 12px 0 24px; border-right: 1px solid var(--exa-rule); }
  .preview { min-width: 0; min-height: 0; display: flex; padding: 20px 24px 24px; }
  .preview > :global(.stage) { flex: 1; }

  .search { position: relative; margin-right: 12px; }
  .search svg { position: absolute; left: 11px; top: 50%; width: 16px; height: 16px; translate: 0 -50%; fill: none; stroke: var(--exa-muted); stroke-width: 1.8; stroke-linecap: round; }
  input { width: 100%; box-sizing: border-box; padding: 9px 12px 9px 34px; border: 0; border-radius: 12px; background: var(--exa-stock); color: var(--exa-text); font: inherit; font-size: 14px; outline: none; }
  input:focus { box-shadow: inset 0 0 0 1px var(--exa-accent), 0 0 0 3px var(--exa-accent-soft); background: var(--exa-surface); }
  .filters { display: flex; flex-wrap: wrap; gap: 4px; margin-right: 12px; }
  .filters button { padding: 4px 10px; border: 0; border-radius: 999px; background: none; color: var(--exa-muted); font: inherit; font-size: 12.5px; cursor: pointer; box-shadow: inset 0 0 0 1px var(--exa-rule); }
  .filters button:hover { color: var(--exa-text); }
  .filters button.on { background: var(--exa-text); color: var(--exa-surface); box-shadow: none; }
  .num { font-variant-numeric: tabular-nums; opacity: 0.7; }

  .scroll { flex: 1; min-height: 0; overflow: auto; padding: 4px 12px 24px 0; display: grid; align-content: start; gap: 18px; }
  h3 { margin: 0 0 6px; padding: 0 10px; font-size: 12px; font-weight: 650; letter-spacing: 0.02em; text-transform: uppercase; color: var(--exa-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }
  .row { width: 100%; display: grid; gap: 2px; padding: 8px 10px; border: 0; border-radius: 10px; background: none; color: var(--exa-text); font: inherit; text-align: left; cursor: pointer; }
  .row:hover { background: var(--exa-hover); }
  .row.on { background: var(--exa-accent-soft); }
  .row:focus-visible, .all:focus-visible, .filters button:focus-visible, .back:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .title { font-size: 13.5px; font-weight: 600; line-height: 1.3; }
  .sub { font-size: 12px; color: var(--exa-body); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .facts { display: flex; flex-wrap: wrap; gap: 0 10px; font-size: 11.5px; color: var(--exa-muted); }
  .facts:empty { display: none; }
  .kit { grid-template-columns: 1fr auto; }
  .kit .facts { grid-column: 1; }
  .kit .go { grid-row: 1 / 3; grid-column: 2; align-self: center; font-size: 12px; color: var(--exa-accent); opacity: 0; }
  .kit:hover .go, .kit:focus-visible .go { opacity: 1; }
  .stage.review { color: var(--exa-accent); }
  .stage.done { color: var(--exa-ok); }
  .all { margin: 4px 10px 0; padding: 0; border: 0; background: none; color: var(--exa-accent); font: inherit; font-size: 12.5px; cursor: pointer; }
  .none { color: var(--exa-muted); padding: 0 10px; }
  .note { margin: 0 10px; font-size: 12.5px; line-height: 1.45; color: var(--exa-muted); }
  .archive { display: grid; gap: 18px; }
  .archive h4 { margin: 4px 10px -8px; padding-top: 14px; border-top: 1px solid var(--exa-rule); font-size: 12.5px; font-weight: 600; color: var(--exa-muted); }
  .row.old .title { font-weight: 550; color: var(--exa-body); }
  .filters button.quiet:not(.on) { box-shadow: inset 0 0 0 1px transparent; }
  .tag.arch { background: none; box-shadow: inset 0 0 0 1px var(--exa-rule); color: var(--exa-muted); }

  .tag { padding: 2px 8px; border-radius: 999px; background: var(--exa-stock); color: var(--exa-body); font-weight: 650; font-size: 11.5px; }
  .back { display: none; padding: 0; border: 0; background: none; color: var(--exa-accent); font: inherit; font-size: 12.5px; cursor: pointer; }
  code { font-size: 12px; color: var(--exa-muted); }
  .plain { padding: 6px 10px; border: 0; border-radius: 8px; background: none; color: var(--exa-accent); font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
  .plain:hover { background: var(--exa-accent-soft); }
  .hint { margin: auto; text-align: center; color: var(--exa-muted); font-size: 13.5px; }
  .hint p { margin: 4px 0; }
  .hint strong { color: var(--exa-text); }
  kbd { padding: 1px 6px; border-radius: 5px; background: var(--exa-stock); box-shadow: inset 0 -1px 0 var(--exa-rule); font: inherit; font-size: 12px; }

  /* Narrow: the list, or the lesson picked from it with a way back. */
  @media (max-width: 860px) {
    .library { display: block; height: auto; }
    .list { padding: 16px 4px 0 16px; border: 0; }
    .scroll { overflow: visible; }
    .preview { padding: 16px; }
    .library:not(.picked) .preview, .library.picked .list { display: none; }
    .back { display: inline; margin-right: 4px; }
  }
</style>
