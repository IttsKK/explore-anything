<script lang="ts">
  /** What the picture leaves out, said once and small, so the main words don't have to hedge. */
  let { text }: { text: string } = $props();
</script>

<p><b>Simplified</b> {text}</p>

<style>
  p { margin: 6px 0 10px; font-size: 12.5px; line-height: 1.4; color: var(--exa-muted); }
  b { font-weight: 650; margin-right: 3px; }
</style>
