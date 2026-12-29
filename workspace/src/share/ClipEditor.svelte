<script lang="ts">
  import { project } from "@explore/protocol";
  import { onDestroy, onMount, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import type { Host } from "../host.ts";
  import { coloursOf, Composer, type Dress } from "./compose.ts";
  import type { Clip } from "./recorder.svelte.ts";

  /** The clip just recorded, looping as it will look. Its title can still change; then it's kept as a video or a GIF. */
  interface Props {
    clip: Clip;
    title: string;
    host: Host;
    onagain: () => void;
    onclose: () => void;
  }
  let { clip, title, host, onagain, onclose }: Props = $props();

  let words = $state(untrack(() => title));
  let credit = $state(true);
  let making = $state<"" | "video" | "GIF">("");
  let done = $state(0);
  let kept = $state<{ what: string; path: string }>();
  let problem = $state("");
  let el: HTMLElement;
  let shown = $state<HTMLElement>();
  let composer: Composer | undefined;
  let gone = false;

  const from = project.site.replace(/^https?:\/\//, "");
  const dress = (): Dress => ({ title: words, colours: coloursOf(el), from: credit ? (project.published ? from : "Made with Explore Anything") : undefined });
  $effect(() => {
    void [words, credit];
    composer?.redress(dress());
  });

  onMount(() => {
    composer = new Composer(clip, dress(), 1280);
    composer.canvas.setAttribute("role", "img");
    composer.canvas.setAttribute("aria-label", "Your clip");
    shown!.append(composer.canvas);
    const t0 = performance.now();
    void (async () => {
      while (!gone) {
        // Making the file gets the computer to itself.
        if (!making) await composer!.draw(composer!.at((performance.now() - t0) % (clip.ms + 500))).catch(() => {});
        await new Promise((r) => requestAnimationFrame(r));
      }
      composer!.close();
    })();
  });
  onDestroy(() => (gone = true));

  async function keep(what: "video" | "GIF") {
    [making, done, problem, kept] = [what, 0, "", undefined];
    try {
      const { toGif, toVideo } = await import("./encode.ts");
      const file = await (what === "video" ? toVideo : toGif)(clip, dress(), (k) => {
        if (gone) throw new Error("closed");
        done = k;
      });
      if (gone) return;
      const name = (words.trim() || title).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "lesson";
      kept = { what, path: await host.clip!.save(`${name}.${file.type.split("/")[1]}`, file) };
    } catch (e) {
      if (!gone) problem = typeof e === "string" ? e : (e as Error).message || "Couldn't save it.";
    } finally {
      making = "";
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && !making && onclose()} />

<div class="editor" role="dialog" aria-label="Your clip" bind:this={el} transition:fade={{ duration: 160 }}>
  <div class="picture" bind:this={shown}></div>
  <div class="side">
    <label class="title">
      <span>The question on top</span>
      <input bind:value={words} maxlength="110" placeholder="What did you ask?" disabled={!!making} />
    </label>
    <label class="credit"><input type="checkbox" bind:checked={credit} disabled={!!making} /> Say where it was made</label>
    <div class="buttons">
      <button class="main" disabled={!!making} onclick={() => keep("video")}>Save video</button>
      <button disabled={!!making} onclick={() => keep("GIF")}>Save GIF</button>
    </div>
    <p class="status" role="status" class:bad={problem}>
      {#if making}Making the {making}… {Math.round(done * 100)}%
      {:else if problem}{problem}
      {:else if kept}{kept.what === "GIF" ? "GIF" : "Video"} saved to {kept.path}{#if host.clip?.reveal}.{" "}<button class="text" onclick={() => host.clip!.reveal!(kept!.path)}>Show it</button>{/if}
      {:else}Video for posts, GIF for a README.{/if}
    </p>
    <div class="end">
      <button class="text" disabled={!!making} onclick={onagain}>Record again</button>
      <button class="text" onclick={onclose}>Close</button>
    </div>
  </div>
</div>

<style>
  .editor { position: absolute; inset: 0; z-index: 30; box-sizing: border-box; padding: 52px 22px 20px; display: grid; grid-template-columns: minmax(0, 1fr) 232px; gap: 22px; align-items: center; background: var(--exa-stock); border-radius: inherit; }
  .picture { min-width: 0; min-height: 0; height: 100%; display: grid; place-items: center; }
  .picture :global(canvas) { max-width: 100%; max-height: 100%; min-width: 0; min-height: 0; object-fit: contain; border-radius: 12px; box-shadow: var(--exa-shadow); }
  .side { display: grid; gap: 14px; }
  .title { display: grid; gap: 6px; font-size: 12.5px; font-weight: 600; color: var(--exa-body); }
  .title input { height: 38px; padding: 0 12px; border: 1px solid var(--exa-rule); border-radius: 10px; background: var(--exa-raised); color: var(--exa-text); font: inherit; font-size: 14px; }
  .title input:focus { outline: none; border-color: var(--exa-accent); }
  .credit { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--exa-body); }
  .credit input { width: 16px; height: 16px; margin: 0; accent-color: var(--exa-accent); }
  .buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .buttons button { height: 38px; border: 0; border-radius: 10px; font: inherit; font-weight: 650; font-size: 13.5px; background: var(--exa-raised); color: var(--exa-text); box-shadow: inset 0 0 0 1px var(--exa-rule); cursor: pointer; }
  .buttons .main { background: var(--exa-accent); color: var(--exa-on-accent); box-shadow: none; }
  button:disabled { opacity: 0.5; cursor: default; }
  button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
  .status { margin: 0; min-height: 34px; font-size: 12.5px; line-height: 1.4; color: var(--exa-muted); overflow-wrap: anywhere; }
  .bad { color: var(--exa-warn); }
  .text { padding: 4px 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 650; color: var(--exa-accent); cursor: pointer; }
  .status .text { padding: 0; font-size: inherit; }
  .end { display: flex; justify-content: space-between; }
  @container exa-window (max-width: 619.98px) {
    .editor { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; padding: 48px 14px 14px; gap: 14px; }
    .side { gap: 10px; }
  }
</style>
