<script lang="ts">
  import type { Host } from "../host.ts";

  /** The end of a lesson someone else's AI made: how to ask a question of your own. */
  let { guest }: { guest: NonNullable<Host["guest"]> } = $props();
</script>

{guest.line} <a href={guest.href}>{guest.action}</a>

<style>
  a { color: var(--exa-accent); font-weight: 650; text-underline-offset: 2px; }
</style>
