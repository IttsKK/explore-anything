<script lang="ts">
  import { formatLive, parseText, type ScopeModel } from "@explore/engine";
  import type { Scope } from "@explore/protocol";
  import { atWidest } from "./present.ts";

  /**
   * Lesson text: paragraphs, **bold**, *italic* and live numbers. When numbers can
   * change, the widest version is laid out unseen underneath, so the words
   * around them never reflow the panel.
   */
  interface Props {
    text: string;
    scope: Scope;
    model: ScopeModel;
    /** Settings to size live numbers for; without them the text is sized as it is now. */
    samples?: Scope[];
    tag?: string;
  }
  let { text, scope, model, samples, tag }: Props = $props();

  const paragraphs = $derived(parseText(text));
  const live = $derived(paragraphs.some((p) => p.some((r) => "expr" in r)));
  const widest = $derived(live && samples ? parseText(atWidest(text, samples, model)) : undefined);
  const value = (expr: string) => formatLive(expr, scope, model);
</script>

{#snippet body(ps: typeof paragraphs)}
  {#if tag}<span class="tag">{tag}</span>{/if}
  {#each ps as runs, i (i)}
    <p>
      {#each runs as r, j (j)}
        {#if "expr" in r}<span class="num" class:b={r.bold} class:i={r.italic}>{value(r.expr)}</span>{:else if r.code}<code>{r.text}</code>{:else if r.bold && r.italic}<b><i>{r.text}</i></b>{:else if r.bold}<b>{r.text}</b>{:else if r.italic}<i>{r.text}</i>{:else}{r.text}{/if}
      {/each}
    </p>
  {/each}
{/snippet}

{#if widest}
  <div class="stack">
    <div class="sizer" aria-hidden="true">{@render body(widest)}</div>
    <div>{@render body(paragraphs)}</div>
  </div>
{:else}
  <div>{@render body(paragraphs)}</div>
{/if}

<style>
  .stack { display: grid; }
  .stack > * { grid-area: 1 / 1; }
  .sizer { visibility: hidden; }
  p { margin: 0; }
  p + p { margin-top: 0.6em; }
  b, .b { color: var(--exa-text); font-weight: 650; }
  .i { font-style: italic; }
  code { font: 0.92em ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: var(--exa-text); background: var(--exa-stock); border-radius: 5px; padding: 1px 4px; overflow-wrap: anywhere; }
  .tag { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 2px; color: var(--tag, var(--exa-muted)); }
</style>
