<script lang="ts">
  import type { Host } from "../host.ts";
  import GuestLine from "./GuestLine.svelte";
  import type { Recap } from "./recap.ts";

  /** The end of a chapter: a check that draws itself, then what the learner worked out, one step at a time. */
  let { recap, guest, then }: { recap: Recap; guest?: Host["guest"]; /** The chapter after this one, if it's there. */ then?: string | undefined } = $props();
</script>

<div class="recap" class:part={!recap.complete}>
  {#if recap.complete}<svg class="seal" viewBox="0 0 44 44" aria-hidden="true">
    <circle class="ring" cx="22" cy="22" r="19" />
    <path class="check" d="M13.5 22.6l5.6 5.6 11.4-12.4" />
  </svg>{/if}
  <div class="kicker">{recap.kicker}</div>
  <h2>{recap.title}</h2>
  <p class="meta num">{recap.meta}</p>
  {#if recap.lines.length}
    <h3>{recap.complete ? "What you worked out" : "What was in it"}</h3>
    <ol>
      {#each recap.lines as line, i (line.id)}
        <li class={line.mark} style="--i: {i}">
          <span class="dot" aria-hidden="true">
            {#if line.mark === "done"}<svg viewBox="0 0 12 12"><path d="M2.5 6.4 5 8.8l4.5-5.3" /></svg>{/if}
          </span>
          <span class="text">
            <span class="title">{line.title}</span>
            {#if line.detail}<span class="detail num">{line.detail}</span>{/if}
          </span>
        </li>
      {/each}
    </ol>
  {/if}
  <p class="hint" style="--i: {recap.lines.length}">{#if guest}<GuestLine {guest} />{:else if then}Next: {then}{:else}Want to go deeper? Ask in chat and the next chapter opens here.{/if}</p>
</div>

<style>
  .recap { padding-top: 6px; }
  .seal { display: block; width: 44px; height: 44px; margin-bottom: 12px; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .ring { stroke: var(--exa-ok); stroke-width: 2.5; fill: var(--exa-ok-soft); stroke-dasharray: 120; stroke-dashoffset: 0; transform: rotate(-90deg); transform-origin: center; transform-box: fill-box; animation: ring 0.6s var(--exa-ease-out) backwards; }
  .check { stroke: var(--exa-ok); stroke-width: 3; stroke-dasharray: 30; animation: draw 0.35s 0.45s var(--exa-ease-out) backwards; }
  .seal { animation: pop 0.5s 0.55s var(--exa-spring) backwards; }
  .kicker { font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--exa-ok); margin-bottom: 4px; }
  .part .kicker { color: var(--exa-muted); }
  h2 { font-size: 19px; line-height: 1.25; font-weight: 750; margin: 0 0 4px; letter-spacing: -0.01em; }
  .meta { margin: 0 0 18px; font-size: 12.5px; color: var(--exa-muted); }
  h3 { margin: 0 0 6px; font-size: 12px; font-weight: 700; color: var(--exa-muted); }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  li { display: grid; grid-template-columns: 20px 1fr; align-items: start; gap: 10px; padding: 6px 0; animation: rise 0.4s calc(0.7s + var(--i) * 0.08s) var(--exa-ease-out) backwards; }
  /* Every dot sits on its title's first line, the same way whether or not a detail follows. */
  .dot { width: 20px; height: 20px; margin-top: -1px; border-radius: 50%; display: grid; place-items: center; background: var(--exa-hover); box-sizing: border-box; }
  .dot svg { width: 11px; height: 11px; fill: none; stroke: #fff; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .done .dot { background: var(--exa-ok); }
  .open .dot { background: none; border: 2px solid var(--exa-rule); }
  .text { display: grid; gap: 1px; min-width: 0; }
  .title { font-size: 13.5px; font-weight: 650; color: var(--exa-text); line-height: 1.35; }
  .detail { font-size: 12.5px; color: var(--exa-muted); line-height: 1.35; }
  .hint { margin: 16px 0 0; font-size: 12.5px; color: var(--exa-muted); animation: rise 0.4s calc(0.7s + var(--i) * 0.08s) var(--exa-ease-out) backwards; }
  @keyframes ring { from { stroke-dashoffset: 120; fill: transparent; } }
  @keyframes draw { from { stroke-dashoffset: 30; } }
  @keyframes pop { 40% { transform: scale(1.08); } }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { .seal, .ring, .check, li, .hint { animation: none; } }
</style>
