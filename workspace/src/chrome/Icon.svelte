<script lang="ts">
  /** The few icons the window needs, drawn as simple rounded strokes. */
  let { name, size = 16 }: { name: "undo" | "reset" | "list" | "lessons" | "replay" | "link" | "check" | "share" | "film"; size?: number } = $props();
</script>

<svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
  {#if name === "undo"}
    <path d="M5.5 4 L2.5 7 L5.5 10" />
    <path d="M2.8 7 H9.5 a3.5 3.5 0 0 1 0 7 H7" />
  {:else if name === "list"}
    <path d="M6 4 H13.5 M6 8 H13.5 M6 12 H13.5" />
    <path d="M2.6 4 h0.1 M2.6 8 h0.1 M2.6 12 h0.1" stroke-width="2.2" />
  {:else if name === "replay"}
    <path d="M12.8 8 a4.8 4.8 0 1 1 -1.5 -3.5" />
    <path d="M11.8 1.8 V4.9 H8.7" />
    <path d="M6.6 6.1 L10 8 L6.6 9.9 Z" fill="currentColor" stroke-width="1.2" />
  {:else if name === "link"}
    <path d="M6.8 9.2 a2.6 2.6 0 0 0 3.7 0 L12.8 6.9 a2.6 2.6 0 0 0 -3.7 -3.7 L8.2 4.1" />
    <path d="M9.2 6.8 a2.6 2.6 0 0 0 -3.7 0 L3.2 9.1 a2.6 2.6 0 0 0 3.7 3.7 L7.8 11.9" />
  {:else if name === "share"}
    <path d="M8 9.8 V2.4 M5.2 5 L8 2.2 L10.8 5" />
    <path d="M5 7.4 H4.4 a1.6 1.6 0 0 0 -1.6 1.6 V12 a1.6 1.6 0 0 0 1.6 1.6 H11.6 a1.6 1.6 0 0 0 1.6 -1.6 V9 a1.6 1.6 0 0 0 -1.6 -1.6 H11" />
  {:else if name === "film"}
    <rect x="1.8" y="4" width="8.6" height="8" rx="2" />
    <path d="M10.4 7.4 L14.2 5.4 V10.6 L10.4 8.6" />
  {:else if name === "check"}
    <path d="M3.5 8.5 L6.5 11.5 L12.5 4.5" />
  {:else if name === "lessons"}
    <rect x="2.5" y="2.5" width="11" height="4.5" rx="1.6" />
    <rect x="2.5" y="9" width="11" height="4.5" rx="1.6" />
  {:else}
    <path d="M3.2 8 a4.8 4.8 0 1 0 1.5-3.5" />
    <path d="M4.2 1.8 V4.9 H7.3" />
  {/if}
</svg>

<style>
  svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
</style>
