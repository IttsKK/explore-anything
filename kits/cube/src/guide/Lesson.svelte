<script lang="ts">
  import type { Method } from "../model/learn.ts";
  import Progress from "./Progress.svelte";
  import Steps from "./Steps.svelte";
  import type { Teaching } from "./teaching.svelte.ts";
  import Turns from "./Turns.svelte";

  /** How a stage works, before trying it. */
  interface Props { t: Teaching; method: Method; /** What they'll do next, on their own cube. */ then: string; theirs: boolean; /** Back from the first step goes somewhere. */ leaves: boolean; onnext(): void; onback(): void; onskip(): void; onagain(): void; /** Shows it on their own cube instead, once the camera has seen it. */ onmine(): void; pieces: { done: number; of: number } | undefined }
  let { t, method, then, theirs, leaves, onnext, onback, onskip, onagain, onmine, pieces }: Props = $props();
</script>

<div class="words">
  <Progress learning {method} name={t.stage} over={false} phase={0} {pieces} />
  {#if t.example}<p class="example">An example, not your cube</p>{/if}
  {#key t.i}<h3>{t.beat.title}</h3>{#if t.beat.how}<Steps how={t.beat.how} />{:else}<p>{t.beat.say}</p>{/if}{/key}
</div>
{#if t.beat.moves.length}<Turns moves={t.beat.moves} made={t.made} over={t.made >= t.beat.moves.length} />{/if}
<div class="ways">
  <div class="ways row go">
    <button class="plain back" disabled={!t.i && !leaves} onclick={onback}>Back</button>
    <button class="main" onclick={onnext}>{t.last ? (t.example ? "Now on my cube" : "Do this one together") : "Next"}<kbd>space</kbd></button>
  </div>
  <div class="ways row small">
    {#if t.beat.moves.length || t.beat.peek}<button class="quiet" onclick={onagain}>Show that again</button>{/if}
    <button class="quiet" onclick={onskip}>{t.example ? "I know this one" : "I'll try it myself"}</button>
    {#if t.example && theirs}<button class="quiet" onclick={onmine}>Show me on my cube</button>{/if}
  </div>
  {#if t.last && t.example && then}<p class="tip">First: {then}</p>{/if}
</div>

<style>
  .example { margin-bottom: 4px; font-size: 12.5px; font-weight: 600; color: var(--exa-muted); }
</style>
