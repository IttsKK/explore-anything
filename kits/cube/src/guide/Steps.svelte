<script lang="ts">
  import type { Steps } from "../model/steps.ts";

  /** A stage's few steps, numbered. `on`: the one they're on, with the ones before it done. */
  let { how, on }: { how: Steps; on?: number | undefined } = $props();
</script>

<ol>{#each how.steps as step, i (i)}<li class:past={on !== undefined && i < on} class:later={on !== undefined && i > on}><b class="num">{i + 1}</b><span>{step}</span></li>{/each}</ol>
{#if how.mind && on === undefined}<p class="mind">{how.mind}</p>{/if}

<style>
  ol { list-style: none; margin: 2px 0 0; padding: 0; display: flex; flex-direction: column; gap: 7px; }
  li { display: flex; gap: 9px; font-size: 14px; line-height: 1.4; color: var(--exa-text); text-wrap: pretty; }
  b { flex: none; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: color-mix(in srgb, var(--exa-accent) 14%, transparent); color: var(--exa-accent); font-size: 12px; font-weight: 700; }
  li { transition: opacity 0.25s; }
  .past, .later { opacity: 0.5; }
  .mind { margin-top: 8px; font-size: 13px; color: var(--exa-muted); }
  :global(.short) .mind { display: none; }
  :global(.short) ol { gap: 4px; }
  :global(.short) li { font-size: 13px; line-height: 1.35; }
  :global(.short) b { width: 18px; height: 18px; font-size: 11px; }
</style>
