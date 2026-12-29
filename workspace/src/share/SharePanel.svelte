<script lang="ts">
  import { scale } from "svelte/transition";
  import Icon from "../chrome/Icon.svelte";
  import type { Host } from "../host.ts";
  import type { Workspace } from "@explore/protocol";

  /** What the learner can do with a lesson beside playing it: film themselves playing with it, or send it. */
  interface Props {
    lesson: Workspace;
    host: Host;
    onfilm: () => void;
    onclose: () => void;
    problem: string;
  }
  let { lesson, host, onfilm, onclose, problem }: Props = $props();
  let el = $state<HTMLElement>();
  let copied = $state<"" | "link" | "prompt" | "failed">("");
  let long = $state(0);

  /** The longest link X takes; Discord stops at 2,000 characters a message. */
  const LONG = 4000;

  async function copy() {
    const length = await host.share!(lesson);
    copied = length ? "link" : "failed";
    long = length && length > LONG ? length : 0;
  }
  async function shorten() {
    copied = (await host.copy?.(`Get me a short link to the Explore Anything lesson "${lesson.title}": share_lesson with workspace ${lesson.id} and to "gist". Check with me before you put it online.`)) ? "prompt" : "failed";
  }

  $effect(() => el?.querySelector("button")?.focus());
  function outside(e: PointerEvent) {
    if (!el?.contains(e.target as Node) && !(e.target as Element).closest?.("[data-share]")) onclose();
  }
</script>

<!-- A press inside a live scene never reaches this page; the window losing focus to it does. -->
<svelte:window onpointerdown={outside} onblur={() => document.activeElement?.tagName === "IFRAME" && onclose()} onkeydown={(e) => e.key === "Escape" && onclose()} />

<div class="share" role="dialog" aria-label="Share this lesson" tabindex="-1" bind:this={el} transition:scale={{ start: 0.96, duration: 140 }}>
  {#if host.clip}
    <button class="row" onclick={onfilm}>
      <Icon name="film" />
      <span><b>Record a clip</b><small>Up to 15 seconds of you playing with it</small></span>
    </button>
  {/if}
  {#if host.share}
    <button class="row" onclick={copy}>
      <Icon name={copied === "link" ? "check" : "link"} />
      <span><b>{copied === "link" ? "Link copied" : "Copy link"}</b><small>Plays in any browser</small></span>
    </button>
  {/if}
  {#if long && host.copy}
    <div class="note">
      This link is {long.toLocaleString("en")} characters, too long for X or Discord.
      <button class="text" onclick={shorten}>{copied === "prompt" ? "Copied. Paste it in your chat" : "Copy a prompt that gets a short one"}</button>
    </div>
  {/if}
  {#if copied === "failed"}<p class="note bad" role="alert">Couldn't copy it. Click in the window and try again.</p>{/if}
  {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
</div>

<style>
  .share {
    position: absolute; z-index: 20; top: 42px; right: 10px; width: min(284px, calc(100% - 20px)); box-sizing: border-box; padding: 5px; border-radius: 14px; background: var(--exa-raised);
    box-shadow: var(--exa-shadow), inset 0 0 0 1px var(--exa-rule); display: grid; gap: 1px; transform-origin: top right; outline: none;
  }
  .row { display: flex; align-items: center; gap: 11px; min-height: 48px; padding: 7px 10px; border: 0; border-radius: 10px; background: none; color: var(--exa-text); font: inherit; text-align: left; cursor: pointer; }
  .row :global(svg) { flex: none; color: var(--exa-muted); }
  .row:hover, .row:focus-visible { background: var(--exa-hover); outline: none; }
  .row:focus-visible { box-shadow: inset 0 0 0 2px var(--exa-accent); }
  .row span { display: grid; gap: 1px; }
  b { font-size: 13px; font-weight: 650; }
  small { font-size: 11.5px; font-weight: 500; color: var(--exa-muted); }
  .note { margin: 2px 10px 8px; font-size: 12px; line-height: 1.4; color: var(--exa-body); }
  .bad { color: var(--exa-warn); }
  .text { display: block; padding: 4px 0; border: 0; background: none; font: inherit; font-weight: 650; color: var(--exa-accent); text-align: left; cursor: pointer; }
</style>
