<script lang="ts">
  import "@explore/kit-core/theme.css";
  import { onMount } from "svelte";
  import { fly } from "svelte/transition";
  import type { Api } from "../lib/api.ts";
  import Confirm from "./Confirm.svelte";
  import Empty from "./Empty.svelte";
  import type { HomeState } from "./home.svelte.ts";
  import HomeHeader from "./HomeHeader.svelte";
  import LessonMenu from "./LessonMenu.svelte";
  import LessonSet from "./LessonSet.svelte";
  import QuickLooks from "./QuickLooks.svelte";
  import SettingsView from "./SettingsView.svelte";
  import ViewSwitch from "./ViewSwitch.svelte";

  /**
   * Home: what you see when you open Explore Anything yourself. Your lessons, as pictures in a
   * grid or rows in a list, a quiet heading where several share a subject; click
   * one to open it. Each has a "…" menu (edit with your agent, delete). And settings.
   */
  let { home, api, theme }: { home: HomeState; api: Api; theme: "system" | "light" | "dark" } = $props();

  /** Below this a list row keeps only its "…" (edit is in there too). */
  const NARROW = 560;
  let width = $state(0);
  let root = $state<HTMLElement>();
  const narrow = $derived(width > 0 && width < NARROW);
  // ?theme= (dev) wins; otherwise the learner's setting, live as they change it.
  const look = $derived(theme === "system" ? home.settings.theme : theme);
  // Which theme home is drawn in, so each lesson shows the picture taken in it.
  const darkQuery = matchMedia("(prefers-color-scheme: dark)");
  let systemDark = $state(darkQuery.matches);
  $effect(() => {
    const on = () => (systemDark = darkQuery.matches);
    darkQuery.addEventListener("change", on);
    return () => darkQuery.removeEventListener("change", on);
  });
  $effect(() => {
    home.theme = look === "dark" || (look === "system" && systemDark) ? "dark" : "light";
  });
  const { sections, quick } = $derived(home.layout);
  const empty = $derived(home.loaded && !sections.length && !quick.length);
  const lessons = $derived(home.view === "lessons");

  onMount(() => {
    void home.start().then(() => api.homeReady());
    // Lessons change while home is open (an agent writes one, a window saves a picture): catch up when you come back.
    const refresh = () => void home.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  });
</script>

<div bind:this={root} class="exa home" data-theme={look === "system" ? undefined : look} bind:clientWidth={width} oncontextmenu={(e) => e.preventDefault()} role="application" aria-label="Your lessons">
  <HomeHeader title={lessons ? "Your lessons" : "Settings"} back={!lessons} onback={() => (home.view = "lessons")} onsettings={() => ((home.menu = undefined), (home.view = "settings"))}>
    {#snippet tools()}
      <!-- Only where it changes something: quick looks are rows either way. -->
      {#if sections.length}<ViewSwitch value={home.settings.homeView} onchange={(v) => home.saveSettings({ homeView: v })} />{/if}
    {/snippet}
  </HomeHeader>
  <main class="scroll">
    <div class="column" class:fill={empty && lessons} class:wide={lessons && home.settings.homeView === "grid"}>
      {#if !lessons}
        <SettingsView {home} />
      {:else if empty}
        <Empty />
      {:else}
        {#each sections as section, i (section.key)}
          <section class="section" style:animation-delay="{Math.min(i, 6) * 40}ms" aria-label={section.title ?? "Recent lessons"}>
            {#if section.title}<h2>{section.title}{#if section.lessons.length > 1}<span class="count num">{section.lessons.length}</span>{/if}</h2>{/if}
            <LessonSet lessons={section.lessons} {home} {narrow} />
          </section>
        {/each}
        {#if quick.length}<QuickLooks {quick} {home} {narrow} folded={sections.length > 0} />{/if}
        <!-- With only a few lessons, a quiet word on where new ones come from. -->
        {#if home.loaded && home.lessons.length < 4}<p class="more">Ask your AI about anything else, and the lesson shows up here.</p>{/if}
      {/if}
    </div>
  </main>
  <!-- Always there, so screen readers hear each new line (a copied prompt, an error). -->
  <div class="live" role="status" aria-live="polite">
    {#key home.toastId}
      {#if home.toast}<div class="toast" transition:fly={{ y: 8, duration: 200 }}>{home.toast}</div>{/if}
    {/key}
  </div>
  {#if home.menu && root}{#key home.menu}<LessonMenu menu={home.menu} {home} within={root} />{/key}{/if}
  {#if home.ask}<Confirm ask={home.ask} onclose={() => (home.ask = undefined)} />{/if}
</div>

<style>
  .home {
    position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; box-sizing: border-box; cursor: default;
    border-radius: var(--exa-radius-lg); box-shadow: inset 0 0 0 1px var(--exa-rule); background: var(--exa-surface); color: var(--exa-text);
    animation: arrive 0.32s var(--exa-spring);
  }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; padding: 2px 16px 24px; }
  /* minmax(0, …): a long title ellipsizes instead of widening the column past the window. */
  .column { max-width: 720px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; align-content: start; }
  .column.wide { max-width: 1080px; }
  .column.fill { min-height: 100%; align-content: center; }
  .section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; animation: rise 0.35s var(--exa-ease-out) backwards; }
  h2 { margin: 0; display: flex; align-items: baseline; gap: 8px; min-width: 0; font-size: 13px; font-weight: 650; color: var(--exa-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .count { font-weight: 600; color: var(--exa-faint); }
  .more { margin: 0; text-align: center; font-size: 12.5px; color: var(--exa-muted); }
  .live { position: absolute; left: 16px; right: 16px; bottom: 16px; z-index: 5; display: flex; justify-content: center; pointer-events: none; }
  .toast {
    box-sizing: border-box; max-width: 100%; padding: 10px 16px; border-radius: 12px; background: var(--exa-deep); color: #fff; font-size: 13px; font-weight: 600;
    box-shadow: var(--exa-shadow); text-align: center; text-wrap: balance;
  }
  @keyframes arrive { from { opacity: 0; transform: scale(0.985); } }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { .home, .section { animation: none; } }
</style>
