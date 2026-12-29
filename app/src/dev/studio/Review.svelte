<script lang="ts">
  import "@explore/kit-core/theme.css";
  import { onMount, tick, untrack } from "svelte";
  import { kits as loaded } from "../../kits.ts";
  import { lessons } from "../script.ts";
  import { ideaUrl, listKits, STAGES, writeStatus, type FreshRun, type KitSummary, type Mark, type Stage, type Tab, type Where } from "./api.ts";
  import ConceptView from "./ConceptView.svelte";
  import Fresh from "./Fresh.svelte";
  import GatesView from "./GatesView.svelte";
  import NotesPanel from "./NotesPanel.svelte";
  import type { Place } from "./notes.ts";
  import Preview from "./Preview.svelte";
  import Sidebar from "./Sidebar.svelte";

  /**
   * The studio's review mode (?view=studio&mode=review): every kit's concept and plan, its components and
   * lessons at any window size and theme, its gate results, and the reviewer's notes,
   * which builders read and answer.
   */
  const SIZES = ["880×620", "420×720", "1200×800"] as const;
  const TABS: { id: Tab; label: string }[] = [
    { id: "concept", label: "Concept" },
    { id: "components", label: "Components" },
    { id: "lessons", label: "Lessons" },
    { id: "gates", label: "Gates" },
  ];

  const params = new URLSearchParams(location.search);
  let kits = $state<KitSummary[]>([]);
  let selected = $state(params.get("kit") ?? undefined);
  let tab = $state<Tab>((params.get("tab") as Tab) ?? "lessons");
  let item = $state(params.get("item") ?? undefined);
  let size = $state(params.get("size") ?? SIZES[0]);
  let theme = $state(params.get("theme") ?? "light");
  let frame = $state<HTMLIFrameElement>();
  let goStep: number | undefined;
  let concept = $state<ReturnType<typeof ConceptView>>();
  // Marking a part of the preview for a note: picked (pending, goes in the next note) or a
  // note's mark opened again. Either shows only at the place it was made.
  let marking = $state(false);
  let marked = $state<{ mark: Mark; at: string; pending: boolean }>();
  let quote = $state<string>();
  let conceptView = $state<"mockups" | "plan">("mockups");
  // A fresh agent answering a learner's question: its lesson is listed (and shown live) as it's written.
  let freshRun = $state<FreshRun | null>();
  let asking = $state(false);
  // The lesson step on screen, kept up to date so the notes on it show as the reviewer goes.
  let liveStep = $state<number>();
  // A note's mark shown while the pointer is on it; the marks of the notes on screen.
  let peek = $state<Mark>();
  let pins = $state<Mark[]>([]);
  // A concept kit's parts (idea/kit.json), for notes about one of them before it's built.
  let conceptParts = $state<string[]>([]);

  const kit = $derived(kits.find((k) => k.id === selected));
  const components = $derived(loaded.find((k) => k.manifest.id === selected)?.manifest.components.map((c) => `${selected}.${c.type}`) ?? []);
  // At the concept stage a kit's built examples, if any, belong to an old version: only its prototype and fresh lessons count.
  const ownLessons = (name: string) => name.startsWith(`proto-${selected}-`) || name.startsWith(`fresh-${selected}-`);
  const builtLessons = (name: string, l: object) => kit?.status.stage !== "concept" && !name.startsWith("fresh-") && !name.startsWith("proto-") && (kit?.examples.includes(name) || JSON.stringify(l).includes(`"${selected}.`));
  // Lesson files change under the studio (script.ts updates the list in place): count the changes so the list follows.
  let lessonsVersion = $state(0);
  onMount(() => {
    const bump = () => lessonsVersion++;
    window.addEventListener("exa:lessons", bump);
    return () => window.removeEventListener("exa:lessons", bump);
  });
  const lessonNames = $derived((void lessonsVersion, Object.entries(lessons)).filter(([name, l]) => ownLessons(name) || builtLessons(name, l)).sort(([a, left], [b, right]) => {
    // Shipped examples first, then prototypes, then learner trials newest first.
    const rank = (name: string) => name.startsWith("fresh-") ? 2 : name.startsWith("proto-") ? 1 : 0;
    return rank(a) - rank(b) || (right.fresh?.at ?? "").localeCompare(left.fresh?.at ?? "") || a.localeCompare(b);
  }).map(([name]) => name));
  const live = $derived(freshRun?.kit === selected ? freshRun : undefined);
  const lessonItems = $derived(live && !lessonNames.includes(live.name) ? [live.name, ...lessonNames] : lessonNames);
  const items = $derived(tab === "components" ? components : tab === "lessons" ? lessonItems : []);
  const current = $derived(item && items.includes(item) ? item : items[0]);
  const [w, h] = $derived(size.split("×").map(Number) as [number, number]);
  // The theme goes in the URL only for a fresh page; switching it later is a message (below), so
  // the lesson in the preview keeps its place.
  const page = $derived(
    !current
      ? ""
      : tab === "components"
        ? `/?view=gallery&kind=${current}&embed`
        : current === live?.name && (live.page || !(current in lessons))
          ? (live.page ?? "")
          : `/?view=demo&lesson=${current}&auto=1&pace=0&panel=0&embed${lessons[current]?.fresh?.concept ? `&concept=${selected}` : ""}`,
  );
  const src = $derived(page && `${page}&theme=${untrack(() => theme)}`);
  $effect(() => {
    const t = theme;
    const f = frame;
    if (!f) return;
    const send = () => f.contentWindow?.postMessage({ exa: "theme", theme: t }, location.origin);
    send();
    f.addEventListener("load", send);
    return () => f.removeEventListener("load", send);
  });

  let kitsLoaded = $state(false);
  async function refresh() {
    kits = await listKits();
    kitsLoaded = true;
    if (!selected || !kits.some((k) => k.id === selected)) selected = kits[0]?.id;
  }

  onMount(() => {
    void refresh();
    const timer = setInterval(refresh, 8000);
    return () => clearInterval(timer);
  });

  // Keep the place in the URL, so a reload or a shared link lands here.
  $effect(() => {
    const q = new URLSearchParams({ view: "studio", mode: "review", ...(selected ? { kit: selected } : {}), tab, ...(current ? { item: current } : {}), size, theme });
    history.replaceState(null, "", `?${q}`);
  });

  const place = $derived(`${selected}|${tab}|${tab === "concept" ? conceptView : `${current}|${size}|${theme}`}`);
  const mark = $derived(peek ?? (marked?.at === place ? marked.mark : undefined));
  const at = $derived<Place>({ tab, item: current, step: tab === "lessons" ? liveStep : undefined, size });
  // At the concept stage the parts are the concept's, not an old build's.
  const parts = $derived(kit?.status.stage === "concept" || !components.length ? conceptParts : components);
  const hasIdea = $derived(!!kit?.idea);

  $effect(() => {
    if (tab !== "lessons") return;
    const timer = setInterval(() => (liveStep = step()), 400);
    return () => clearInterval(timer);
  });

  $effect(() => {
    const id = selected;
    conceptParts = [];
    if (!id || !hasIdea) return;
    fetch(`${ideaUrl(id)}kit.json`)
      .then((r) => (r.ok ? r.json() : { components: [] }))
      .then((k: { components?: { type: string }[] }) => {
        if (selected === id) conceptParts = (k.components ?? []).map((c) => `${id}.${c.type}`);
      })
      .catch(() => {});
  });
  const pick = (m: Mark) => ((marked = { mark: m, at: place, pending: true }), (marking = false));
  const attached = $derived({ ...(marked?.pending && marked.at === place ? { mark: marked.mark.what } : {}), ...(quote ? { quote } : {}) });
  function unattach(which: "mark" | "quote") {
    if (which === "mark") marked = undefined;
    else quote = undefined;
  }

  /** The step on screen in a lesson preview, numbered from 1. */
  function step(): number | undefined {
    const ws = (frame?.contentWindow as (Window & { exa?: { workspace: { at: string; plan: { id: string }[] } } }) | null)?.exa?.workspace;
    const i = ws?.plan.findIndex((p) => p.id === ws.at) ?? -1;
    return i >= 0 ? i + 1 : undefined;
  }

  function here(): Where {
    const base: Where =
      tab === "concept" && concept
        ? { tab, ...concept.where() }
        : { tab, ...(current ? { item: current } : {}), ...(tab === "lessons" ? { step: step() } : {}), ...(tab === "components" || tab === "lessons" ? { size, theme } : {}) };
    const where = { ...base, ...(marked?.pending && marked.at === place ? { mark: marked.mark } : {}), ...(quote ? { quote } : {}) };
    // What the note carries is used up by it.
    marked = undefined;
    quote = undefined;
    return where;
  }

  async function go(where: Where) {
    marking = false;
    tab = where.tab;
    if (where.tab === "concept") {
      await tick();
      concept?.go(where.item, where.mark ? undefined : where.section);
      await tick();
    } else {
      if (where.item) item = where.item;
      if (where.size) size = where.size;
      if (where.theme) theme = where.theme;
      goStep = where.step;
      if (goStep) await toStep();
    }
    marked = where.mark ? { mark: where.mark, at: place, pending: false } : undefined;
  }

  /** Once the lesson in the preview is written, go to the note's step. */
  async function toStep() {
    for (let i = 0; i < 60 && goStep; i++) {
      await new Promise((r) => setTimeout(r, 250));
      type Rt = { workspace: { id: string; plan: { id: string }[]; steps: Record<string, unknown> }; handle: (r: unknown) => Promise<unknown> };
      const rt = (frame?.contentWindow as (Window & { exa?: Rt }) | null)?.exa;
      const plan = rt?.workspace.plan ?? [];
      if (!rt || !plan.length || plan.some((p) => !(p.id in rt.workspace.steps))) continue;
      const target = plan[goStep - 1];
      goStep = undefined;
      if (target) await rt.handle({ op: "go_to_step", workspace: rt.workspace.id, step: target.id });
    }
  }

  async function setStage(stage: Stage) {
    if (!kit) return;
    await writeStatus(kit.id, { ...kit.status, stage });
    await refresh();
  }
</script>

<div class="review-root">
  <Sidebar {kits} {selected} onselect={(id) => ((selected = id), (item = undefined))} />
  <main>
    {#if kit}
      <header>
        <div class="title">
          <h1>{kit.id}</h1>
          <select value={kit.status.stage} onchange={(e) => setStage(e.currentTarget.value as Stage)} aria-label="Stage">
            {#each STAGES as s (s)}<option value={s}>{s}</option>{/each}
          </select>
          {#if kit.status.round}<span class="round">round {kit.status.round}</span>{/if}
          {#if kit.status.stage === "concept" || kit.status.stage === "review"}
            <button class="next" onclick={() => setStage("rework")} title="Your notes for this round are in: the builder picks them up next">Send back for next round</button>
          {:else if kit.status.stage === "rework"}
            <span class="round">waiting on the builder</span>
          {/if}
        </div>
        <nav class="tabs">
          {#each TABS as t (t.id)}
            <button class:on={tab === t.id} onclick={() => (tab = t.id)}>{t.label}</button>
          {/each}
        </nav>
      </header>
      {#if tab === "concept"}
        <ConceptView {kit} bind:this={concept} bind:quote bind:view={conceptView} {marking} {mark} onpick={pick} oncancel={() => (marking = false)} />
      {:else if tab === "gates"}
        <GatesView {kit} />
      {:else}
        {#if tab === "lessons"}<Fresh kit={kit.id} bind:run={freshRun} bind:asking onstart={(name) => (item = name)} />{/if}
        {#if !items.length}
          <p class="empty">
            {tab === "components" ? "Nothing built yet." : "No lessons yet."}
            {#if tab === "lessons" && !asking}<button class="plain" onclick={() => (asking = true)}>Ask as a learner…</button>{/if}
          </p>
        {:else}
          <div class="toolbar">
            <select value={current} onchange={(e) => (item = e.currentTarget.value)} aria-label={tab === "components" ? "Component" : "Lesson"}>
              {#each items as name (name)}<option value={name}>{name}{name.startsWith("fresh-") ? " (trial)" : name.startsWith("proto-") ? " (prototype)" : ""}{lessons[name]?.fresh?.without ? ` (without ${selected})` : ""}</option>{/each}
            </select>
            <div class="seg">
              {#each SIZES as s (s)}<button class:on={size === s} onclick={() => (size = s)}>{s}</button>{/each}
            </div>
            <div class="seg">
              <button class:on={theme === "light"} onclick={() => (theme = "light")}>Light</button>
              <button class:on={theme === "dark"} onclick={() => (theme = "dark")}>Dark</button>
            </div>
            {#if tab === "lessons" && !asking && !live}<button class="plain" onclick={() => (asking = true)} title="A fresh agent, with nothing but Explore Anything, answers your question in a live window">Ask as a learner…</button>{/if}
            <span class="grow"></span>
            <button class="plain" onclick={() => frame?.contentWindow?.location.reload()}>Restart</button>
            <a class="plain" href={page && `${page}&theme=${theme}`} target="_blank" rel="noreferrer">Open in tab ↗</a>
          </div>
          {#if src}
            <Preview {src} width={w} height={h} bind:frame {marking} {mark} {pins} onpick={pick} oncancel={() => (marking = false)} />
          {:else}
            <p class="empty">{live && live.state !== "failed" ? "Opening the window…" : "Nothing to show."}</p>
          {/if}
        {/if}
      {/if}
    {:else}
      <p class="empty">{kitsLoaded ? "No kits yet." : "Loading kits…"}</p>
    {/if}
  </main>
  {#if kit}
    <NotesPanel
      kit={kit.id}
      round={kit.status.round}
      {here}
      {at}
      {parts}
      bind:pins
      onpeek={(m) => (peek = m)}
      ongo={go}
      onchange={refresh}
      {attached}
      {unattach}
      canMark={tab !== "gates" && !(tab === "concept" && conceptView === "plan")}
      {marking}
      onmark={() => ((marking = !marking), (marked = undefined))}
    />
  {/if}
</div>

<style>
  .review-root { height: 100%; min-height: 0; display: flex; overflow: hidden; }
  main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 14px; padding: 16px 20px 16px; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .title { display: flex; align-items: baseline; gap: 10px; }
  h1 { margin: 0; font-size: 20px; }
  .round { font-size: 12.5px; color: var(--exa-muted); }
  .next { margin-left: 6px; padding: 5px 12px; border: 0; border-radius: 8px; background: var(--exa-accent); color: var(--exa-surface); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
  .toolbar select { max-width: 300px; text-overflow: ellipsis; }
  select { padding: 5px 8px; border: 0; border-radius: 8px; background: var(--exa-stock); color: var(--exa-text); font: inherit; font-size: 13px; cursor: pointer; }
  .tabs, .seg { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--exa-stock); }
  .tabs button, .seg button { padding: 5px 12px; border: 0; border-radius: 8px; background: none; color: var(--exa-muted); font: inherit; font-size: 13px; cursor: pointer; font-variant-numeric: tabular-nums; }
  .tabs button.on, .seg button.on { background: var(--exa-surface); color: var(--exa-text); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }
  .toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .grow { flex: 1; }
  .plain { padding: 5px 10px; border: 0; border-radius: 8px; background: none; color: var(--exa-accent); font: inherit; font-size: 13px; cursor: pointer; text-decoration: none; }
  .plain:hover { background: var(--exa-accent-soft); }
  .empty { margin: 60px auto; color: var(--exa-muted); }
</style>
