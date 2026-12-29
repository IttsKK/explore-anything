<script lang="ts">
  import Glyph from "./Glyph.svelte";

  /** Grid or list: two icons in the same sliding pill the lesson's choice control uses. Arrow keys move between them. */
  let { value, onchange }: { value: "grid" | "list"; onchange: (v: "grid" | "list") => void } = $props();
  const options = [
    { id: "grid", label: "Grid" },
    { id: "list", label: "List" },
  ] as const;
  let buttons: HTMLButtonElement[] = $state([]);
  const at = $derived(value === "list" ? 1 : 0);

  function key(e: KeyboardEvent) {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const next = (at + dir + 2) % 2;
    onchange(options[next]!.id);
    buttons[next]?.focus();
  }
</script>

<div class="seg" role="radiogroup" aria-label="Show lessons as" style:--at={at}>
  <span class="pill" aria-hidden="true"></span>
  {#each options as o, i (o.id)}
    <button bind:this={buttons[i]} role="radio" aria-checked={i === at} aria-label={o.label} title={o.label} tabindex={i === at ? 0 : -1} class:on={i === at} onclick={() => onchange(o.id)} onkeydown={key}>
      <Glyph name={o.id} size={15} />
    </button>
  {/each}
</div>

<style>
  .seg { position: relative; flex: none; display: grid; grid-template-columns: 1fr 1fr; padding: 3px; border-radius: 11px; background: var(--exa-stock); }
  .pill {
    position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 2); border-radius: 8px; background: var(--exa-raised);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--exa-ink) 14%, transparent); transform: translateX(calc(100% * var(--at))); transition: transform 0.3s var(--exa-spring);
  }
  button {
    position: relative; width: 30px; height: 24px; display: grid; place-items: center; border: 0; border-radius: 8px; background: none;
    color: var(--exa-muted); cursor: pointer; transition: color 0.2s var(--exa-ease);
  }
  button:hover:not(.on) { color: var(--exa-text); }
  button.on { color: var(--exa-accent); cursor: default; }
  button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--exa-accent); }
  @media (prefers-reduced-motion: reduce) { .pill { transition: none; } }
</style>
