<script lang="ts">
  /** A small padlock: marks a setting held where it is (a step's locked value), on the setting itself. */
  let { size = 11 }: { size?: number } = $props();
</script>

<svg class="lock" viewBox="0 0 16 16" width={size} height={size} role="img" aria-label="Held for this step">
  <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
  <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
</svg>

<style>
  .lock { flex: none; display: inline-block; vertical-align: -1px; fill: currentColor; }
  path { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
</style>
