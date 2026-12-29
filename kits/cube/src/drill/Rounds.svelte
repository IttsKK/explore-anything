<script lang="ts">
  import type { Got } from "../model/drill.ts";

  /** A mark for each go: filled for one they got, open for one that needed help. */
  let { got, of, title }: { got: readonly Got[]; of: number; title: string } = $props();
  const SAY = { together: "together", own: "on your own", hint: "with a hint", shown: "with the turns", missed: "missed" };
</script>

<div class="top"><span>{title}</span><span class="num">{Math.min(got.length + 1, of)} of {of}</span></div>
<div class="marks">{#each { length: of }, i}<i class={got[i]?.how ?? ""} class:now={i === got.length} title={got[i] ? `${got[i].name}: ${SAY[got[i].how]}` : undefined}></i>{/each}</div>

<style>
  .top { display: flex; justify-content: space-between; gap: 10px; font-size: 12.5px; font-weight: 600; color: var(--exa-muted); }
  .marks { display: flex; gap: 5px; margin: 8px 0 14px; }
  i { flex: 1; height: 6px; border-radius: 3px; background: var(--exa-grid); box-sizing: border-box; transition: background 0.25s; }
  .own { background: var(--exa-ok); }
  .together { background: var(--exa-muted); opacity: 0.45; }
  .hint { background: color-mix(in srgb, var(--exa-ok) 45%, var(--exa-grid)); }
  .shown, .missed { background: none; box-shadow: inset 0 0 0 1.5px var(--exa-warn); }
  .now { background: var(--exa-accent); }
  :global(.short) .marks { margin: 5px 0 8px; }
</style>
