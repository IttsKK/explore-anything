<script lang="ts">
  import { formatLive, type ScopeModel } from "@explore/engine";
  import type { Readout, Scope } from "@explore/protocol";

  /** Live numbers above the visual. Each keeps room for its widest value, so the row never jumps. */
  interface Props {
    readouts: Readout[];
    scope: Scope;
    model: ScopeModel;
    samples: Scope[];
    /** Values a beat is counting right now: readouts that follow one light up while it climbs. */
    counting?: string[];
    /** Short on room (StagePanel): a little tighter, so the visual keeps its legible height. */
    dense?: boolean;
    /** Out of sight, keeping their room, while a walkthrough shows other settings. */
    quiet?: boolean;
  }
  let { readouts, scope, model, samples, counting = [], dense = false, quiet = false }: Props = $props();
  const follows = (of: string) => counting.some((n) => new RegExp(`(^|[^\\w.])${n}([^\\w]|$)`).test(of));

  const widest = $derived(
    readouts.map((r) => samples.reduce((w, s) => Math.max(w, formatLive(r.of, s, model, r.format).length), 0)),
  );
</script>

<div class="readouts" class:dense class:quiet>
  {#each readouts as r, i (r.label + i)}
    <div class="readout">
      <div class="k">{r.label}</div>
      <div class="v num {r.tone ?? ''}" class:counting={follows(r.of)} style:min-width="{widest[i]}ch">{formatLive(r.of, scope, model, r.format)}</div>
    </div>
  {/each}
</div>

<style>
  .readouts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 6px; }
  .readout { background: var(--exa-surface); border-radius: 12px; padding: 6px 11px 7px; min-width: 84px; animation: rise 0.35s var(--exa-ease-out); }
  .k { font-size: 11px; font-weight: 600; color: var(--exa-muted); letter-spacing: 0.01em; white-space: nowrap; }
  .v { font-size: 17px; font-weight: 700; margin-top: 1px; color: var(--exa-text); white-space: nowrap; }
  .readouts { transition: opacity 0.35s var(--exa-ease-out); }
  .quiet { opacity: 0; visibility: hidden; transition-duration: 0s; }
  .dense { margin-bottom: 4px; }
  .dense .readout { padding: 3px 10px 4px; }
  .dense .v { font-size: 16px; margin-top: 0; }
  .accent { color: var(--exa-accent); }
  .ok { color: var(--exa-ok); }
  .warn { color: var(--exa-warn); }
  .v { transition: color 0.3s var(--exa-ease); }
  .v.counting { color: var(--exa-accent); }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
</style>
