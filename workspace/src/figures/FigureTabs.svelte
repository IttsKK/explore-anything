<script lang="ts">
  import { enter } from "../runtime/navigation.ts";
  import type { WorkspaceRuntime } from "../runtime/runtime.svelte.ts";

  /**
   * The figures of a set, one tab each, above the figure. A tab whose figure is
   * still being written shimmers until it's ready. Too many for the width scroll
   * sideways, fading at the edge that has more.
   */
  let { rt }: { rt: WorkspaceRuntime } = $props();
  const ws = $derived(rt.workspace);
  const here = $derived(rt.builtFor);

  let list = $state<HTMLDivElement>();
  let left = $state(0);
  let right = $state(0);
  const measure = () => {
    if (!list) return;
    left = Math.min(24, list.scrollLeft);
    right = Math.min(24, Math.max(0, list.scrollWidth - list.clientWidth - list.scrollLeft));
  };
  $effect(() => {
    if (!list) return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  });
  // The figure showing is always in view.
  $effect(() => {
    const tab = list?.querySelector<HTMLElement>(`[data-id="${here}"]`);
    tab?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  const open = (id: string) => id in ws.steps && id !== here && enter(rt, id);

  /** Arrow keys move along the tabs, as in any tab strip. */
  function keydown(e: KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const written = ws.plan.filter((p) => p.id in ws.steps);
    const i = written.findIndex((p) => p.id === here) + (e.key === "ArrowRight" ? 1 : -1);
    const to = written[i];
    if (!to) return;
    e.preventDefault();
    open(to.id);
    list?.querySelector<HTMLElement>(`[data-id="${to.id}"]`)?.focus();
  }
</script>

<div class="tabs" role="tablist" aria-label="Figures" tabindex="-1" bind:this={list} onscroll={measure} onkeydown={keydown} style:--left="{left}px" style:--right="{right}px" class:fade={left > 0 || right > 0}>
  {#each ws.plan as entry, i (entry.id)}
    {@const ready = entry.id in ws.steps}
    <button
      role="tab"
      data-id={entry.id}
      aria-selected={entry.id === here}
      tabindex={entry.id === here ? 0 : -1}
      class:here={entry.id === here}
      class:pending={!ready}
      disabled={!ready}
      onclick={() => open(entry.id)}
    >
      <span class="n">{i + 1}</span><span class="label">{entry.title}</span>
    </button>
  {/each}
</div>

<style>
  .tabs { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; padding: 0 0 2px; min-width: 0; }
  .tabs::-webkit-scrollbar { display: none; }
  .tabs.fade { mask-image: linear-gradient(to right, transparent, #000 var(--left), #000 calc(100% - var(--right)), transparent); }
  button {
    flex: none; display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 6px; border: 0; border-radius: 10px; background: none;
    font: inherit; font-size: 13.5px; font-weight: 600; white-space: nowrap; color: var(--exa-muted); cursor: pointer; transition: background 0.15s, color 0.15s;
  }
  button:hover:not(:disabled):not(.here) { background: var(--exa-hover); color: var(--exa-text); }
  button:disabled { cursor: default; }
  button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: -2px; }
  .here { background: var(--exa-stock); color: var(--exa-text); }
  .n {
    flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 11.5px; font-weight: 700;
    background: var(--exa-hover); color: var(--exa-muted); transition: background 0.3s, color 0.3s;
  }
  .here .n { background: var(--exa-accent-soft); color: var(--exa-accent); }
  .pending .label {
    background: linear-gradient(90deg, var(--exa-muted) 0%, var(--exa-faint) 50%, var(--exa-muted) 100%) 0 0 / 200% 100%;
    -webkit-background-clip: text; background-clip: text; color: transparent; animation: shimmer 1.4s linear infinite;
  }
  @keyframes shimmer { to { background-position: -200% 0; } }
  @media (prefers-reduced-motion: reduce) { .pending .label { animation: none; } }
</style>
