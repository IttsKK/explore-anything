<script lang="ts">
  import { Icon } from "@explore/kit-core/ui";
  import type { ComponentProps } from "svelte";
  import type { ComponentContext } from "@explore/kit-core";
  import type { Tape } from "../scan/tape.svelte.ts";
  import Choices from "./Choices.svelte";
  import Keep from "./Keep.svelte";

  /** The corner of the picture: scan again, and how much help, how far a press goes and how fast. */
  type Props = ComponentProps<typeof Choices> & { tape: Tape; ctx: ComponentContext; /** While a scan is still in question, it can be saved. */ keep: boolean; going: boolean; /** What the camera button says; none hides it. */ scan: string; onscan(): void };
  let { tape, ctx, keep, going, scan, onscan, ...rest }: Props = $props();
  let open = $state(false);
</script>

<svelte:window onpointerdown={(e) => { if (open && !(e.target as Element).closest?.(".prefs, .gear")) open = false; }} />

<div class="tools">
  {#if keep && tape.some && ctx.keepRecording}<Keep {tape} keep={ctx.keepRecording} onkept={(path) => ctx.record(`Saved a recording of their cube scan, to have it looked at: ${path}`)} />{/if}
  {#if going}
    {#if scan}<button class="tool" onclick={() => { open = false; onscan(); }} title="Scan the cube again"><svg viewBox="0 0 24 24"><Icon name="camera" x={12} y={12} size={19} /></svg><span>{scan}</span></button>{/if}
    <button class="tool gear" class:on={open} onclick={() => (open = !open)} aria-label="Help and speed" title="Help and speed"><svg viewBox="0 0 24 24"><Icon name="sliders" x={12} y={12} size={19} /></svg></button>
    {#if open}<Choices {...rest} />{/if}
  {/if}
</div>
