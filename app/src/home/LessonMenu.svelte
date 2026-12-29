<script lang="ts">
  import { untrack } from "svelte";
  import { scale } from "svelte/transition";
  import { canShare } from "../lib/share.ts";
  import Glyph from "./Glyph.svelte";
  import type { HomeState, Menu } from "./home.svelte.ts";

  /**
   * A lesson's menu, under (or over, near the bottom) its "…" button, inside home.
   * Arrow keys move through it, Escape or Tab or a click elsewhere closes it, and
   * focus goes back to the button.
   */
  let { menu, home, within }: { menu: Menu; home: HomeState; within: HTMLElement } = $props();
  // Fixed for the life of the menu: closing it clears home.menu, and with it this prop.
  const { lesson, anchor } = untrack(() => menu);
  let el = $state<HTMLDivElement>();
  let items: HTMLButtonElement[] = $state([]);

  const W = 236;
  const ITEM = 45;
  const H = canShare ? 96 + ITEM : 96;
  /** Bumped as the lessons scroll, so the menu follows its button. */
  let moved = $state(0);
  const place = $derived.by(() => {
    void moved;
    const box = within.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(at.right - box.left - W, box.width - W - 8));
    const below = at.bottom - box.top + 6;
    const up = below + H > box.height - 8;
    return { left, top: up ? at.top - box.top - H - 6 : below, up };
  });

  $effect(() => items[0]?.focus());

  function close(refocus = true) {
    home.menu = undefined;
    if (refocus) anchor.focus();
  }
  function run(action: () => void) {
    close();
    action();
  }
  function key(e: KeyboardEvent) {
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") return e.preventDefault(), close();
    if (e.key === "Tab") return close(false);
    const dir = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    items[(i + dir + items.length) % items.length]?.focus();
  }
  /** The lessons scrolled: follow the button, or close once it's scrolled out of sight. */
  function scrolled() {
    const view = anchor.closest(".scroll")?.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    if (view && (at.bottom < view.top || at.top > view.bottom)) return close(false);
    moved++;
  }
  function outside(e: PointerEvent) {
    if (!el?.contains(e.target as Node) && !anchor.contains(e.target as Node)) close(false);
  }
</script>

<svelte:window onpointerdown={outside} onresize={() => close(false)} />
<svelte:document onscrollcapture={scrolled} />

<div
  bind:this={el}
  class="menu"
  role="menu"
  tabindex="-1"
  aria-label="“{lesson.title}”"
  style:left="{place.left}px"
  style:top="{place.top}px"
  style:transform-origin={place.up ? "bottom right" : "top right"}
  onkeydown={key}
  transition:scale={{ start: 0.96, duration: 140 }}
>
  <button bind:this={items[0]} role="menuitem" class="item" onclick={() => run(() => void home.copyPrompt(lesson))}>
    <Glyph name="copy" size={15} />
    <span class="words"><span>Edit with your agent</span><span class="hint">Copies a prompt for your chat</span></span>
  </button>
  {#if canShare}
    <button bind:this={items[1]} role="menuitem" class="item" onclick={() => run(() => void home.copyLink(lesson))}>
      <Glyph name="link" size={15} />
      <span class="words"><span>Copy link</span><span class="hint">Opens in any browser</span></span>
    </button>
  {/if}
  <button bind:this={items[canShare ? 2 : 1]} role="menuitem" class="item danger" onclick={() => run(() => home.confirmDelete(lesson))}>
    <Glyph name="trash" size={15} />
    <span class="words"><span>Delete…</span></span>
  </button>
</div>

<style>
  .menu {
    position: absolute; z-index: 8; width: 236px; box-sizing: border-box; padding: 4px; border-radius: 13px; background: var(--exa-raised);
    box-shadow: var(--exa-shadow), inset 0 0 0 1px var(--exa-rule); display: grid; gap: 1px;
  }
  .menu:focus { outline: none; }
  .item {
    display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 6px 10px; border: 0; border-radius: 9px; background: none; text-align: left;
    font-size: 13px; font-weight: 650; color: var(--exa-text); cursor: pointer;
  }
  .item :global(svg) { color: var(--exa-muted); }
  .words { display: grid; gap: 1px; min-width: 0; }
  .hint { font-size: 11.5px; font-weight: 500; color: var(--exa-muted); }
  .item:hover, .item:focus-visible { background: var(--exa-hover); outline: none; }
  .item:focus-visible { box-shadow: inset 0 0 0 2px var(--exa-accent); }
  .danger:hover, .danger:hover :global(svg) { color: var(--exa-warn); }
</style>
