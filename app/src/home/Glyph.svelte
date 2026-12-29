<script lang="ts">
  /** Home's few icons, drawn like the lesson window's: simple rounded strokes. */
  type Name = "settings" | "back" | "copy" | "trash" | "chevron" | "check" | "grid" | "list" | "more" | "link";
  let { name, size = 16 }: { name: Name; size?: number } = $props();
</script>

<svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" class:filled={name === "more"}>
  {#if name === "settings"}
    <path d="M2.5 4.5 H8.5 M11.5 4.5 H13.5 M2.5 11.5 H4.5 M7.5 11.5 H13.5" />
    <circle cx="10" cy="4.5" r="1.6" />
    <circle cx="6" cy="11.5" r="1.6" />
  {:else if name === "back"}
    <path d="M9.5 3.5 L5 8 L9.5 12.5" />
  {:else if name === "copy"}
    <rect x="5.5" y="5.5" width="8" height="8" rx="2" />
    <path d="M10.5 3.2 V3 a1.5 1.5 0 0 0 -1.5 -1.5 H4 a2 2 0 0 0 -2 2 V9 a1.5 1.5 0 0 0 1.5 1.5 H3.6" />
  {:else if name === "link"}
    <path d="M6.8 9.2 a2.6 2.6 0 0 0 3.7 0 L12.8 6.9 a2.6 2.6 0 0 0 -3.7 -3.7 L8.2 4.1" />
    <path d="M9.2 6.8 a2.6 2.6 0 0 0 -3.7 0 L3.2 9.1 a2.6 2.6 0 0 0 3.7 3.7 L7.8 11.9" />
  {:else if name === "trash"}
    <path d="M2.8 4.5 H13.2 M6.5 4.5 V3 a1 1 0 0 1 1 -1 h1 a1 1 0 0 1 1 1 V4.5" />
    <path d="M4 4.5 L4.7 12.6 a1.6 1.6 0 0 0 1.6 1.4 h3.4 a1.6 1.6 0 0 0 1.6 -1.4 L12 4.5" />
  {:else if name === "chevron"}
    <path d="M6.5 4 L10.5 8 L6.5 12" />
  {:else if name === "grid"}
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1.3" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1.3" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1.3" />
    <rect x="9" y="9" width="4.5" height="4.5" rx="1.3" />
  {:else if name === "list"}
    <path d="M6 4 H13.5 M6 8 H13.5 M6 12 H13.5 M2.6 4 H2.7 M2.6 8 H2.7 M2.6 12 H2.7" />
  {:else if name === "more"}
    <circle cx="3.5" cy="8" r="1.4" />
    <circle cx="8" cy="8" r="1.4" />
    <circle cx="12.5" cy="8" r="1.4" />
  {:else}
    <path d="M3.5 8.5 L6.5 11.5 L12.5 4.5" />
  {/if}
</svg>

<style>
  svg { display: block; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .filled { fill: currentColor; stroke: none; }
</style>
