<script lang="ts">
  import type { Mark, Note, Where } from "./api.ts";
  import { fixOf, heading } from "./notes.ts";

  /**
   * One note: where it was seen (click to go there), what it marked, the text, the builder's
   * reply, and what the reviewer can do with it. Hovering shows its mark on the preview.
   */
  let {
    note,
    kit,
    showFix = false,
    pin,
    ongo,
    onset,
    onremove,
    onpeek,
  }: {
    note: Note;
    kit: string;
    /** Say where the fix belongs (when the list isn't already grouped by it). */
    showFix?: boolean;
    /** Its number on the preview, when its mark is outlined there. */
    pin?: number;
    ongo: (where: Where) => void;
    onset: (status: Note["status"]) => void;
    onremove: () => void;
    onpeek?: (mark: Mark | undefined) => void;
  } = $props();

  // Where it was seen; the tab and item go unsaid when the list already says them.
  const known = $derived(note.where.item === fixOf(note).item || showFix);
  const label = (w: Where) => [!known && w.tab, !known && w.item, w.section, w.step && `step ${w.step}`, w.size, w.theme].filter(Boolean).join(" · ");
  const extra = (w: Where) => [w.mark && `▢ ${w.mark.what}`, w.quote && `“${w.quote}”`].filter(Boolean) as string[];
  const fix = $derived(fixOf(note));
  // Worth saying only when the fix isn't where the note was written.
  const elsewhere = $derived(showFix && !(fix.layer === "lesson" && fix.item === note.where.item));
</script>

<li class={note.status} onpointerenter={() => onpeek?.(note.where.mark)} onpointerleave={() => onpeek?.(undefined)}>
  <div class="top">
    {#if pin}<span class="pin">{pin}</span>{/if}
    <button class="where" onclick={() => ongo(note.where)} title="Go there">{label(note.where)}</button>
    {#if note.by === "critic"}<span class="by">critic</span>{/if}
  </div>
  {#if elsewhere}<span class="fix">Fix in: {heading(fix, kit)}</span>{/if}
  {#each extra(note.where) as e (e)}<span class="attached">{e}</span>{/each}
  <p>{note.text}</p>
  {#if note.reply}<p class="reply">{note.reply}</p>{/if}
  <div class="actions">
    {#if note.status === "proposed"}
      <span class="state">Suggested, round {note.round}</span>
      <button onclick={() => onset("open")}>Agree</button>
      <button onclick={() => onset("dismissed")}>Dismiss</button>
    {:else if note.status === "fixed"}
      <span class="state">Fixed, round {note.round}</span>
      <button onclick={() => onset("done")}>Looks good</button>
      <button onclick={() => onset("open")}>Still off</button>
    {:else if note.status === "open"}
      <span class="state">Round {note.round}</span>
      <button onclick={onremove}>Delete</button>
    {:else}
      <span class="state">{note.status === "dismissed" ? "Dismissed" : "Done"}</span>
      <button onclick={() => onset(note.status === "dismissed" ? "proposed" : "open")}>{note.status === "dismissed" ? "Undo" : "Reopen"}</button>
    {/if}
  </div>
</li>

<style>
  li { padding: 10px 12px; border-radius: 12px; background: var(--exa-stock); display: grid; gap: 6px; }
  li.fixed { box-shadow: inset 0 0 0 1.5px var(--exa-ok); background: var(--exa-ok-soft); }
  li.done, li.dismissed { opacity: 0.6; }
  li.proposed { background: var(--exa-surface); box-shadow: inset 0 0 0 1px var(--exa-rule); }
  .top { display: flex; gap: 8px; align-items: baseline; min-width: 0; }
  .pin { flex: none; align-self: center; min-width: 16px; height: 16px; padding: 0 4px; box-sizing: border-box; border-radius: 8px; background: var(--exa-accent); color: var(--exa-surface); font-size: 10.5px; font-weight: 600; line-height: 16px; text-align: center; }
  .by { margin-left: auto; flex: none; font-size: 11px; color: var(--exa-muted); }
  .where { min-width: 0; text-align: left; padding: 0; border: 0; background: none; color: var(--exa-accent); font: inherit; font-size: 11.5px; cursor: pointer; }
  .where:hover { text-decoration: underline; }
  .fix { justify-self: start; padding: 1px 7px; border-radius: 6px; background: var(--exa-accent-soft); color: var(--exa-accent); font-size: 11px; font-weight: 600; }
  .attached { font-size: 11.5px; color: var(--exa-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--exa-text); white-space: pre-wrap; }
  .reply { font-size: 12.5px; color: var(--exa-body); padding-left: 8px; border-left: 2px solid var(--exa-ok); }
  .actions { display: flex; gap: 6px; align-items: center; }
  .state { flex: 1; font-size: 11.5px; color: var(--exa-muted); }
  .actions button { padding: 3px 9px; border: 0; border-radius: 7px; background: var(--exa-surface); color: var(--exa-text); font: inherit; font-size: 12px; cursor: pointer; box-shadow: 0 0 0 1px var(--exa-rule); }
  .actions button:hover { background: var(--exa-hover); }
</style>
