<script lang="ts">
  import { Segmented } from "@explore/kit-core/ui";
  import type { Method } from "../model/learn.ts";
  import type { Prefs } from "../stage/look.ts";

  /** How far a press goes, how fast, and which way to a solved cube. */
  interface Props {
    pref: Prefs;
    onpref(p: Partial<Prefs>): void;
    way?: "learn" | "solve" | undefined;
    onway(to: "learn" | "solve"): void;
    method: Method;
    onmethod(to: Method): void;
  }
  let { pref, onpref, way, onway, method, onmethod }: Props = $props();
  const PRESS = ["1", "2", "3", "all"] as const;
</script>

<div class="prefs">
  <span>Each press makes</span>
  <Segmented label="Turns each press makes" options={["1 turn", "2", "3", "Part"]} value={PRESS.indexOf(pref.press)} onchange={(i) => onpref({ press: PRESS[i]! })} />
  <span>Speed</span>
  <Segmented label="Speed" options={["Slow", "Normal", "Fast"]} value={pref.speed} onchange={(i) => onpref({ speed: i as 0 | 1 | 2 })} />
  {#if way}
    <span>Way there</span>
    <Segmented label="Way there" options={["Teach me", "Fewest turns"]} value={way === "learn" ? 0 : 1} onchange={(i) => onway(i ? "solve" : "learn")} />
    {#if way === "learn"}
      <span>Each piece</span>
      <Segmented label="Each piece" options={["I'll try first", "Show the turns"]} value={pref.help === "turns" ? 1 : 0} onchange={(i) => onpref({ help: i ? "turns" : "try" })} />
      <span>First two layers</span>
      <Segmented label="First two layers" options={["Piece by piece", "In pairs (F2L)"]} value={method === "pairs" ? 1 : 0} onchange={(i) => onmethod(i ? "pairs" : "layers")} />
    {/if}
  {/if}
</div>

<style>
  .prefs { position: absolute; top: 40px; right: 0; width: 280px; max-width: calc(100cqw - 20px); box-sizing: border-box; display: grid; gap: 7px; padding: 14px; border-radius: 16px; background: var(--exa-raised); box-shadow: var(--exa-shadow), inset 0 0 0 1px var(--exa-rule); animation: in 0.2s var(--exa-ease-out); }
  .prefs span { font-size: 12.5px; font-weight: 600; color: var(--exa-muted); }
  .prefs :global(.seg) { margin-bottom: 5px; }
  @keyframes in { from { opacity: 0; transform: translateY(4px); } }
  @media (prefers-reduced-motion: reduce) { .prefs { animation: none; } }
</style>
