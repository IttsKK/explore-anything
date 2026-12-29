<script lang="ts">
  import "@explore/kit-core/theme.css";
  import { onMount } from "svelte";
  import { listKits, type KitSummary } from "./api.ts";
  import Library from "./Library.svelte";
  import Review from "./Review.svelte";
  import Runs from "./Runs.svelte";
  import Showcase from "./Showcase.svelte";

  /**
   * The studio (?view=studio). It opens on the showcase: the best lessons, live, and a box to
   * ask your own question. The library holds the finished work, searchable, with older
   * generations in its archive; runs are fresh coverage generations, by tag; review is the
   * kit review loop. Old links with a kit (&kit=…) still land in review.
   */
  type Mode = "showcase" | "library" | "runs" | "review";
  const MODES: { id: Mode; label: string }[] = [
    { id: "showcase", label: "Showcase" },
    { id: "library", label: "Library" },
    { id: "runs", label: "Runs" },
    { id: "review", label: "Review" },
  ];

  const params = new URLSearchParams(location.search);
  const asked = params.get("mode");
  const first: Mode = asked === "showcase" || asked === "library" || asked === "runs" || asked === "review" ? asked : params.has("kit") ? "review" : "showcase";
  let mode = $state<Mode>(first);
  let showItem = $state(first === "showcase" ? (params.get("item") ?? undefined) : undefined);
  let libItem = $state(first === "library" ? (params.get("item") ?? undefined) : undefined);
  let runItem = $state(first === "runs" ? (params.get("item") ?? undefined) : undefined);
  let runTag = $state(params.get("run") ?? undefined);
  let query = $state(params.get("q") ?? "");
  const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  let theme = $state(params.get("theme") === "dark" || params.get("theme") === "light" ? params.get("theme")! : system);
  let kits = $state<KitSummary[]>([]);
  // Review reads its place from the URL when it opens: bump to open it afresh at a new place.
  let reviewKey = $state(0);

  onMount(() => {
    document.documentElement.classList.add("studio");
    const load = () => listKits().then((k) => (kits = k)).catch(() => {});
    void load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  });

  // Keep the place in the URL, so a reload or a shared link lands here (review keeps its own).
  $effect(() => {
    if (mode === "review") return;
    const item = mode === "showcase" ? showItem : mode === "runs" ? runItem : libItem;
    const q = new URLSearchParams({ view: "studio", ...(mode !== "showcase" ? { mode } : {}), ...(mode === "runs" && runTag ? { run: runTag } : {}), ...(item ? { item } : {}), ...(mode === "library" && query ? { q: query } : {}), ...(theme !== system ? { theme } : {}) });
    history.replaceState(null, "", `?${q}`);
  });

  function go(next: Mode) {
    if (next === "review" && mode !== "review") {
      // Review where it was last left, or its first kit.
      history.replaceState(null, "", `?view=studio&mode=review&theme=${theme}`);
      reviewKey++;
    }
    mode = next;
  }

  function review(kit: string, lesson?: string) {
    history.replaceState(null, "", `?${new URLSearchParams({ view: "studio", mode: "review", kit, tab: "lessons", ...(lesson ? { item: lesson } : {}), theme })}`);
    reviewKey++;
    mode = "review";
  }
</script>

<div class="exa studio" data-theme={theme}>
  <header class="bar">
    <a class="brand" href="?view=studio" onclick={(e) => (e.preventDefault(), go("showcase"))}>
      <span class="spark" aria-hidden="true"></span>
      <span>Explore Anything <span class="muted">Studio</span></span>
    </a>
    <nav aria-label="Studio">
      {#each MODES as m (m.id)}
        <button class:on={mode === m.id} aria-current={mode === m.id ? "page" : undefined} onclick={() => go(m.id)}>{m.label}</button>
      {/each}
    </nav>
    <button
      class="theme"
      onclick={() => (theme = theme === "dark" ? "light" : "dark")}
      aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
      title={theme === "dark" ? "Light theme" : "Dark theme"}
    >
      {#if theme === "dark"}
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" /></svg>
      {:else}
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 12.2A6.5 6.5 0 0 1 7.8 4a6.5 6.5 0 1 0 8.2 8.2Z" /></svg>
      {/if}
    </button>
  </header>

  <main class:review={mode === "review"}>
    {#if mode === "showcase"}
      <Showcase {theme} kits={kits.map((k) => k.id)} bind:item={showItem} onlibrary={() => go("library")} onruns={(tag) => ((runTag = tag), (runItem = undefined), go("runs"))} />
    {:else if mode === "library"}
      <Library {theme} {kits} bind:item={libItem} bind:query onreview={review} />
    {:else if mode === "runs"}
      <Runs {theme} {kits} bind:run={runTag} bind:item={runItem} onreview={review} />
    {:else}
      {#key reviewKey}<Review />{/key}
    {/if}
  </main>
</div>

<style>
  :global(html.studio), :global(html.studio body) { overflow: auto; }
  :global(html.studio body) { padding: 0 !important; background: var(--exa-surface, #fff); }
  .studio { min-height: 100vh; height: 100vh; display: flex; flex-direction: column; }
  .bar {
    flex: none; height: 52px; box-sizing: border-box; padding: 0 16px 0 20px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px;
    border-bottom: 1px solid var(--exa-rule);
  }
  .brand { justify-self: start; display: flex; align-items: center; gap: 10px; color: var(--exa-text); text-decoration: none; font-size: 15px; font-weight: 700; letter-spacing: -0.01em; white-space: nowrap; }
  .brand:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 4px; border-radius: 4px; }
  .muted { color: var(--exa-muted); font-weight: 600; }
  .spark { width: 8px; height: 8px; border-radius: 50%; background: var(--exa-accent); box-shadow: 0 0 0 4px var(--exa-accent-soft); flex: none; }
  nav { display: flex; gap: 2px; padding: 3px; border-radius: 11px; background: var(--exa-stock); }
  nav button { padding: 6px 14px; border: 0; border-radius: 8px; background: none; color: var(--exa-muted); font: inherit; font-size: 13.5px; font-weight: 550; cursor: pointer; }
  nav button:hover { color: var(--exa-text); }
  nav button.on { background: var(--exa-surface); color: var(--exa-text); font-weight: 650; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), 0 0 0 1px var(--exa-rule); }
  nav button:focus-visible, .theme:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 1px; }
  .theme { justify-self: end; width: 34px; height: 34px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--exa-muted); cursor: pointer; }
  .theme:hover { background: var(--exa-hover); color: var(--exa-text); }
  .theme svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  main { flex: 1; min-height: 0; }
  @media (max-width: 960px) {
    .studio { height: auto; }
    main:not(.review) { flex: none; }
    main.review { height: calc(100vh - 52px); flex: none; }
  }
  @media (max-width: 560px) {
    .bar { grid-template-columns: auto 1fr auto; padding: 0 8px 0 14px; }
    .brand .muted { display: none; }
    nav { justify-self: center; }
    nav button { padding: 6px 10px; }
  }
</style>
