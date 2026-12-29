<script lang="ts">
  import type { KitSummary } from "./api.ts";

  /** Every kit, with where it is in the loop and how many notes are waiting. */
  let { kits, selected, onselect }: { kits: KitSummary[]; selected: string | undefined; onselect: (id: string) => void } = $props();

  const gate = (k: KitSummary) => (!k.gates ? "none" : k.gates.failed.length ? "fail" : "pass");
</script>

<nav>
  <header>
    <strong>Kits</strong>
    <span>Review each kit until it's polished</span>
  </header>
  <ul>
    {#each kits as kit (kit.id)}
      <li>
        <button class:on={kit.id === selected} onclick={() => onselect(kit.id)}>
          <span class="name">{kit.id}</span>
          <span class="stage {kit.status.stage}">{kit.status.stage}</span>
          <span class="meta">
            <span class="dot {gate(kit)}" title={gate(kit) === "none" ? "No gate run yet" : gate(kit) === "pass" ? "Gates pass" : "Gates fail"}></span>
            {#if kit.notes.open}<span class="badge" title="Open notes">{kit.notes.open}</span>{/if}
            {#if kit.notes.proposed}<span class="badge proposed" title="A critic's suggestions, waiting for you">{kit.notes.proposed}</span>{/if}
            {#if kit.notes.fixed}<span class="badge fixed" title="Fixed, waiting for you">{kit.notes.fixed}</span>{/if}
          </span>
        </button>
      </li>
    {/each}
  </ul>
</nav>

<style>
  nav { width: 220px; flex: none; display: flex; flex-direction: column; border-right: 1px solid var(--exa-rule); background: var(--exa-stock); }
  header { padding: 18px 16px 14px; display: grid; gap: 2px; }
  header strong { font-size: 15px; }
  header span { font-size: 12px; color: var(--exa-muted); }
  ul { list-style: none; margin: 0; padding: 4px 8px; display: grid; gap: 2px; overflow: auto; }
  button {
    width: 100%; display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; gap: 2px 8px; align-items: center;
    padding: 8px 10px; border: 0; border-radius: 10px; background: none; color: var(--exa-text); font: inherit; text-align: left; cursor: pointer;
  }
  button:hover { background: var(--exa-hover); }
  button.on { background: var(--exa-surface); box-shadow: 0 0 0 1px var(--exa-rule); }
  .name { font-weight: 600; font-size: 13.5px; }
  .meta { grid-row: 1 / 3; grid-column: 2; display: flex; gap: 5px; align-items: center; }
  .stage { font-size: 11.5px; color: var(--exa-muted); }
  .stage.review { color: var(--exa-accent); }
  .stage.done { color: var(--exa-ok); }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--exa-faint); }
  .dot.pass { background: var(--exa-ok); }
  .dot.fail { background: var(--exa-warn); }
  .badge { min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 9px; background: var(--exa-accent); color: var(--exa-surface); font-size: 11px; font-weight: 600; display: grid; place-items: center; font-variant-numeric: tabular-nums; }
  .badge.proposed { background: var(--exa-surface); color: var(--exa-text); box-shadow: inset 0 0 0 1px var(--exa-rule); }
  .badge.fixed { background: var(--exa-ok-soft); color: var(--exa-ok); }
</style>
