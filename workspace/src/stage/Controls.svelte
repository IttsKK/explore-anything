<script lang="ts">
  import type { ScopeModel } from "@explore/engine";
  import ValueControl from "./ValueControl.svelte";

  /**
   * Controls for the lesson values this step lets the learner move (see ValueControl); a value that plays gets a play button.
   * A control that waits (until a prediction is made) keeps its place but stays out of sight, then rises in once it's free.
   * A held one (the step's `locked`) shows where the setting stands, with a lock on the setting itself: the
   * learner sees the whole set of controls, like a real instrument, and which one this step keeps fixed.
   */
  interface Props {
    names: string[];
    current: Record<string, number>;
    model: ScopeModel;
    locked: (name: string) => boolean;
    /** Shown but held this step. */
    held?: string[];
    /** The value that's running, if any. */
    playing?: string;
    /** A guess the learner hasn't made yet: its slider reads "?" until they do. */
    unplaced?: string;
    onchange: (name: string, value: number, settled: boolean) => void;
    onplay: (name: string) => void;
    /** Short on room (StagePanel): rows sit closer and a little shorter, so the visual above keeps its legible height. */
    dense?: boolean;
  }
  let { names, current, model, locked, held = [], playing, unplaced, onchange, onplay, dense = false }: Props = $props();
  /**
   * Word labels line up in a column, so the controls beside them start together. A play button stands
   * in that column too, before its label: the column is wide enough for the longest label, play button
   * and all, and every track starts at the same place (Controls' CSS takes the button off its label).
   */
  const shown = $derived(names.filter((n) => n in model.values));
  const wordy = (n: string) => {
    const l = model.values[n]!.label ?? n;
    return l.length > 3 || l.includes(" ") ? l.length : 0;
  };
  const plays = (n: string) => !!model.values[n]!.play && !held.includes(n);
  const plain = $derived(Math.max(0, ...shown.filter((n) => !plays(n)).map(wordy)));
  const played = $derived(Math.max(0, ...shown.filter(plays).map(wordy)));
  const labelWidth = $derived(plain || played ? `max(${plain * 0.62}em, ${played ? `calc(${played * 0.62}em + ${PLAY_ROOM}px)` : "0px"})` : undefined);
</script>

<script lang="ts" module>
  /** A play button and the gap after it: 30px + 10px (CSS below). */
  const PLAY_ROOM = 40;
</script>

<div class="controls" class:dense style:--label-w={labelWidth}>
  {#each shown as name, i (name)}
    {@const d = model.values[name]!}
    {@const waiting = locked(name)}
    {@const hold = held.includes(name)}
    <div class="control" class:waiting class:hold class:plays={d.play && !hold} style="--i: {i}" inert={waiting || hold}>
      {#if d.play && !hold}
        <button class="play exa-hit" class:on={playing === name} disabled={waiting} onclick={() => onplay(name)} aria-label="{playing === name ? 'Pause' : 'Play'} {d.label ?? name}">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path class="tri" d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.4-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5z" />
            <rect class="bar" x="4" y="3" width="2.8" height="10" rx="1" />
            <rect class="bar" x="9.2" y="3" width="2.8" height="10" rx="1" />
          </svg>
        </button>
      {/if}
      <div class="slide">
        <ValueControl {name} {current} {model} unplaced={unplaced === name} disabled={waiting} held={hold} onchange={(v, settled) => onchange(name, v, settled)} />
      </div>
    </div>
  {/each}
</div>

<style>
  /* Labels size against the controls' width (cqw), the same for every row, with or without a play button. */
  .controls { display: grid; gap: 4px; padding: 4px 2px 0; container-type: inline-size; }
  .control {
    display: flex; align-items: center; gap: 10px; animation: rise 0.35s var(--exa-ease-out);
    transition: opacity 0.35s var(--exa-ease-out), transform 0.45s var(--exa-spring);
    transition-delay: calc(0.12s + var(--i) * 0.08s);
  }
  .waiting { opacity: 0; visibility: hidden; transform: translateY(10px) scale(0.97); transition-delay: 0s; transition-duration: 0s; }
  /* Arriving, the play button lands a beat after its slider. */
  .control:not(.waiting) .play { animation: land 0.45s calc(0.2s + var(--i) * 0.08s) var(--exa-spring) backwards; }
  .slide { flex: 1; min-width: 0; }
  /*
   * The label column: as wide as the longest label, but never more than LABEL_SHARE of the row, so a
   * narrow window keeps the tracks long enough to drag; a label longer than that wraps onto two lines.
   * In a row with a play button the button takes the start of the column, and the label the rest.
   */
  .controls { --label-col: min(var(--label-w, 0px), 38cqw); }
  .slide :global(.label.text) { min-width: var(--label-col); max-width: 38cqw; white-space: normal; line-height: 1.2; overflow-wrap: break-word; }
  .plays .slide :global(.label.text) { min-width: calc(var(--label-col) - 40px); max-width: calc(38cqw - 40px); }
  /* On a phone, choices get the whole row, and their words get the buttons' whole width. */
  @container (max-width: 420px) {
    .slide :global(.seg button) { padding: 0 3px; }
    .slide :global(.row:has(.seg button:nth-of-type(4))) { flex-wrap: wrap; row-gap: 3px; }
    .slide :global(.row:has(.seg button:nth-of-type(4)) .label) { flex: 1 0 100%; max-width: none; }
  }
  .dense { gap: 0; padding-top: 0; --exa-slider-h: 24px; }
  .dense .play { width: 26px; height: 26px; }
  .dense .control { gap: 14px; }
  .dense :global(.row) { min-height: 28px; }
  .play {
    flex: none; display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; cursor: pointer;
    background: var(--exa-accent); color: #fff; box-shadow: 0 2px 0 var(--exa-accent-press);
    transition: transform 0.12s, box-shadow 0.12s, background 0.2s, opacity 0.2s;
  }
  .play:active:not(:disabled) { transform: translateY(1px) scale(0.96); box-shadow: 0 1px 0 var(--exa-accent-press); }
  .play:disabled { opacity: 0.4; cursor: default; }
  .play:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--exa-accent-soft), 0 0 0 5px var(--exa-accent); }
  svg { width: 14px; height: 14px; fill: currentColor; }
  /* Play and pause swap with a quick turn and fade rather than a cut. */
  .tri, .bar { transform-origin: 8px 8px; transition: opacity 0.16s, transform 0.22s var(--exa-spring); }
  .bar { opacity: 0; transform: scale(0.6) rotate(-30deg); }
  .on .tri { opacity: 0; transform: scale(0.6) rotate(30deg); }
  .on .bar { opacity: 1; transform: none; }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  @keyframes land { from { transform: scale(0.6); } }
  @media (prefers-reduced-motion: reduce) { .control, .play { animation: none !important; transition: opacity 0.2s !important; transform: none !important; } }
</style>
