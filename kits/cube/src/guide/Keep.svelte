<script lang="ts">
  import { Icon } from "@explore/kit-core/ui";
  import type { Tape } from "../scan/tape.svelte.ts";

  /** Saves what the camera saw as a file, so a scan that went wrong can be put right. Nothing is kept until it's pressed. */
  interface Props { tape: Tape; keep(name: string, data: Blob): Promise<string>; onkept(path: string): void }
  let { tape, keep, onkept }: Props = $props();
  let is = $state<"ready" | "saving" | "saved" | "failed">("ready");
  let path = $state("");
  let shown = $state(false);

  async function save() {
    if (is === "saving") return;
    is = "saving";
    try {
      const name = `cube-${new Date().toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "")}`;
      path = await keep(name, tape.file());
      is = "saved";
      onkept(path);
    } catch { is = "failed"; }
    shown = true;
  }
</script>

<svelte:window onpointerdown={(e) => { if (shown && !(e.target as Element).closest?.(".kept, .keep")) shown = false; }} />

<button class="tool keep" onclick={save} disabled={is === "saving"} title="Save what the camera just saw, to look at what went wrong"><svg viewBox="0 0 24 24"><Icon name="save" x={12} y={12} size={19} /></svg><span>{is === "saving" ? "Saving…" : "Save recording"}</span></button>
{#if shown}
  <div class="kept" role="status">
    {#if is === "failed"}<p>It couldn't be saved. Try again.</p>
    {:else}<p><b>Saved on this computer.</b> Nothing was sent anywhere. Tell your AI it's there and it can look at what the camera saw.</p><code>{path}</code>{/if}
  </div>
{/if}

<style>
  .kept { position: absolute; top: 40px; right: 0; width: min(270px, 70vw); padding: 13px 15px; border-radius: 14px; background: var(--exa-raised); color: var(--exa-body); box-shadow: inset 0 0 0 1px var(--exa-rule), var(--exa-shadow, none); }
  .kept p { margin: 0; font-size: 13px; line-height: 1.45; }
  .kept code { display: block; margin-top: 8px; font-size: 11.5px; color: var(--exa-muted); overflow-wrap: anywhere; user-select: all; }
</style>
