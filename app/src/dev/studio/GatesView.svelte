<script lang="ts">
  import { shotUrl, type KitSummary } from "./api.ts";

  /** The last `pnpm kit:check` for this kit: what passed, what failed, and the gallery sheets. */
  let { kit }: { kit: KitSummary } = $props();

  const when = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
</script>

<div class="gates">
  {#if !kit.gates}
    <p class="empty">No gate run yet. Run <code>pnpm kit:check {kit.id}</code>.</p>
  {:else}
    <p class="when">Last run {when(kit.gates.at)}</p>
    <ul>
      {#each kit.gates.passed as name (name)}<li class="pass">✓ {name}</li>{/each}
      {#each kit.gates.failed as gate (gate.name)}
        <li class="fail">
          ✗ {gate.name}
          <ul class="problems">{#each gate.problems as p, i (i)}<li>{p}</li>{/each}</ul>
        </li>
      {/each}
    </ul>
    {#each kit.shots as shot (shot)}
      <figure>
        <img src={shotUrl(kit.id, shot)} alt={shot} loading="lazy" />
        <figcaption>{shot.replace(/^gallery-|\.png$/g, "")}</figcaption>
      </figure>
    {/each}
  {/if}
</div>

<style>
  .gates { flex: 1; min-height: 0; overflow: auto; padding-bottom: 32px; }
  .when { margin: 0 0 8px; color: var(--exa-muted); font-size: 12.5px; }
  ul { list-style: none; margin: 0 0 20px; padding: 0; display: grid; gap: 4px; font-size: 13.5px; }
  .pass { color: var(--exa-ok); }
  .fail { color: var(--exa-warn); }
  .problems { margin: 4px 0 8px 16px; gap: 2px; color: var(--exa-body); font-size: 12.5px; font-family: ui-monospace, monospace; }
  figure { margin: 0 0 20px; }
  img { width: 100%; border-radius: 10px; box-shadow: 0 0 0 1px var(--exa-rule); }
  figcaption { font-size: 12px; color: var(--exa-muted); margin-top: 4px; }
  .empty { margin: 40px auto; text-align: center; color: var(--exa-muted); }
</style>
