<script lang="ts">
  import { MAX_MS, type Recorder } from "./recorder.svelte.ts";

  /** Stands where the header was while a clip records. It's above the lesson, so it isn't in the clip. */
  let { recorder }: { recorder: Recorder } = $props();
  const seconds = $derived(Math.floor(recorder.elapsed / 1000));
</script>

<div class="strip" role="status">
  <span class="dot" class:on={recorder.state === "recording"} aria-hidden="true"></span>
  <span class="say">{recorder.state === "recording" ? "Recording. Play with it." : "Getting ready…"}</span>
  <span class="time num" aria-hidden="true">{seconds} / {MAX_MS / 1000}s</span>
  <button onclick={() => recorder.stop()}>Done</button>
  <span class="bar" aria-hidden="true" style:scale="{Math.min(1, recorder.elapsed / MAX_MS)} 1"></span>
</div>

<style>
  .strip { position: relative; flex: none; height: 44px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 0 8px 0 18px; font-size: 13px; font-weight: 600; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--exa-faint); }
  .on { background: var(--exa-hot); }
  .say { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .time { color: var(--exa-muted); }
  button { height: 30px; padding: 0 14px; border: 0; border-radius: 9px; background: var(--exa-text); color: var(--exa-surface); font: inherit; cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .bar { position: absolute; left: 14px; right: 14px; bottom: 4px; height: 2px; border-radius: 1px; background: var(--exa-hot); transform-origin: left; }
</style>
