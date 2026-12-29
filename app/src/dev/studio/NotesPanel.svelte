<script lang="ts">
  import { readNotes, writeNotes, type Fix, type Mark, type Note, type Where } from "./api.ts";
  import NoteCard from "./NoteCard.svelte";
  import { fixOf, groupNotes, heading, isHere, type Place } from "./notes.ts";

  /**
   * The reviewer's notes on a kit. Each note remembers where the reviewer was (tab,
   * component or lesson, step, size, theme), so the builder can find it and the
   * reviewer can jump back, and where its fix belongs (Explore Anything, the kit, a component, a
   * lesson), which is how the list is grouped. Notes on what's on screen come first.
   * Builders mark notes fixed with a reply; the reviewer closes them.
   * A critic agent's notes arrive as proposals: the reviewer agrees (they become open notes
   * for the builder) or dismisses them.
   */
  let {
    kit,
    round,
    here,
    at,
    parts,
    ongo,
    onchange,
    onpeek,
    attached,
    unattach,
    canMark,
    marking,
    onmark,
    pins = $bindable([]),
  }: {
    kit: string;
    round: number;
    here: () => Where;
    /** What's on screen, kept up to date (the lesson step changes as the reviewer goes). */
    at: Place;
    /** The kit's component kinds, for saying a note is about one of them. */
    parts: string[];
    ongo: (where: Where) => void;
    onchange: () => void;
    /** Show (or stop showing) a note's mark on the preview. */
    onpeek: (mark: Mark | undefined) => void;
    /** What the next note carries: a marked part, quoted text. */
    attached: { mark?: string; quote?: string };
    unattach: (which: "mark" | "quote") => void;
    canMark: boolean;
    marking: boolean;
    onmark: () => void;
    /** The marks of the notes on screen, outlined on the preview. */
    pins?: Mark[];
  } = $props();

  let box = $state<HTMLTextAreaElement>();
  // Once a part is marked, the note box is where the reviewer goes next.
  $effect(() => {
    if (attached.mark) box?.focus();
  });

  let notes = $state<Note[]>([]);
  let draft = $state("");
  let show = $state<"open" | "all">("open");
  /** What the next note is about, if the reviewer picked it; else where they are. */
  let about = $state<string>();

  // Builders and critics write notes too, while the panel is open: keep up with the file,
  // and change it one note at a time so nobody's notes are overwritten.
  $effect(() => {
    const id = kit;
    const load = () =>
      void readNotes(id).then((n) => {
        if (kit === id) notes = n;
      });
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  });

  async function change(apply: (all: Note[]) => Note[]) {
    notes = apply(notes);
    const id = kit;
    const next = apply(await readNotes(id));
    await writeNotes(id, next);
    if (kit === id) notes = next;
    onchange();
  }

  const key = (f: Fix) => `${f.layer}:${f.item ?? ""}`;
  const unkey = (k: string): Fix => {
    const [layer, item] = k.split(/:(.*)/) as [Fix["layer"], string];
    return item ? { layer, item } : { layer };
  };
  const options = $derived([
    ...(at.tab === "lessons" && at.item ? [{ layer: "lesson", item: at.item } as Fix] : []),
    ...parts.map((item): Fix => ({ layer: "component", item })),
    { layer: "kit" } as Fix,
    { layer: "shared" } as Fix,
  ]);
  const fallback = $derived(key(fixOf({ where: { tab: at.tab, item: at.item } } as Note)));
  const chosen = $derived(about && options.some((o) => key(o) === about) ? about : fallback);

  function add() {
    const text = draft.trim();
    if (!text) return;
    draft = "";
    const where = here();
    const note: Note = { id: crypto.randomUUID().slice(0, 8), at: new Date().toISOString(), round, where, text, status: "open" };
    if (chosen !== key(fixOf(note))) note.fix = unkey(chosen);
    about = undefined;
    void change((all) => [...all, note]);
  }

  const set = (id: string, status: Note["status"]) => change((all) => all.map((n) => (n.id === id ? { ...n, status } : n)));
  const remove = (id: string) => change((all) => all.filter((n) => n.id !== id));
  // Newest first, except a critic's proposals, which keep the critic's order (most important first).
  const order = { proposed: 0, fixed: 1, open: 2, done: 3, dismissed: 4 };
  const closed = (n: Note) => n.status === "done" || n.status === "dismissed";
  const shown = $derived([...notes].filter((n) => show === "all" || !closed(n)).sort((a, b) => order[a.status] - order[b.status] || (a.status === "proposed" ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at))));
  const onScreen = $derived(shown.filter((n) => isHere(n, at)));
  const groups = $derived(groupNotes(shown.filter((n) => !isHere(n, at))));
  // Marks are in the page's pixels at the size they were made: only show one at that size.
  const fits = (n: Note) => !n.where.size || n.where.size === at.size;
  const peek = (n: Note) => (m: Mark | undefined) => onpeek(m && fits(n) ? m : undefined);
  const pinned = $derived(onScreen.filter((n) => n.where.mark && fits(n)));
  $effect(() => {
    pins = pinned.map((n) => n.where.mark!);
  });
</script>

<aside>
  <header>
    <strong>Notes</strong>
    <div class="switch">
      <button class:on={show === "open"} onclick={() => (show = "open")}>To do</button>
      <button class:on={show === "all"} onclick={() => (show = "all")}>All</button>
    </div>
  </header>
  <form onsubmit={(e) => (e.preventDefault(), add())}>
    <textarea
      bind:this={box}
      bind:value={draft}
      placeholder="What's off here? It's saved with where you are."
      rows="3"
      onkeydown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && add()}
    ></textarea>
    {#if attached.mark || attached.quote}
      <div class="chips">
        {#if attached.mark}<span class="chip" title={attached.mark}><b>Marked</b><span class="t">{attached.mark}</span><button type="button" onclick={() => unattach("mark")} aria-label="Remove the mark">×</button></span>{/if}
        {#if attached.quote}<span class="chip" title={attached.quote}><b>Quote</b><span class="t">“{attached.quote}”</span><button type="button" onclick={() => unattach("quote")} aria-label="Remove the quote">×</button></span>{/if}
      </div>
    {/if}
    <label class="about">
      <span>Fix in</span>
      <select value={chosen} onchange={(e) => (about = e.currentTarget.value)} title="The layer the fix belongs in: a part or the kit's guidance fixes every lesson, not just this one">
        {#each options as o (key(o))}<option value={key(o)}>{o.layer === "lesson" ? "this lesson" : o.layer === "component" ? `part: ${heading(o, kit)}` : o.layer === "kit" ? `the ${kit} kit (guidance, concept)` : "Explore Anything itself (every kit)"}</option>{/each}
      </select>
    </label>
    <div class="row">
      {#if canMark}
        <button type="button" class="mark" class:on={marking} onclick={onmark} title="Click a part of the preview, or drag to outline an area. Esc stops.">{marking ? "Click or drag on the preview…" : "Mark a part"}</button>
      {:else}
        <span class="hint">⌘↵ to add</span>
      {/if}
      <button type="submit" class="add" disabled={!draft.trim()}>Add note</button>
    </div>
  </form>
  <div class="list">
    {#if onScreen.length}
      <section class="here">
        <h3>{at.tab === "lessons" ? at.step ? `On step ${at.step}` : "On this step" : "On this component"}<span>{onScreen.length}</span></h3>
        <ol>
          {#each onScreen as note (note.id)}
            <NoteCard {note} {kit} pin={pinned.indexOf(note) + 1 || undefined} showFix {ongo} onset={(s) => set(note.id, s)} onremove={() => remove(note.id)} onpeek={peek(note)} />
          {/each}
        </ol>
      </section>
    {/if}
    {#each groups as group (group.key)}
      <details open>
        <summary><span class="layer">{{ component: "Part", lesson: "Lesson", kit: "", shared: "" }[group.fix.layer]}</span>{heading(group.fix, kit)}<span class="count">{group.notes.length}</span></summary>
        <ol>
          {#each group.notes as note (note.id)}
            <NoteCard {note} {kit} {ongo} onset={(s) => set(note.id, s)} onremove={() => remove(note.id)} />
          {/each}
        </ol>
      </details>
    {:else}
      {#if !onScreen.length}<p class="empty">Nothing to do. Look around and note anything that's off.</p>{/if}
    {/each}
  </div>
</aside>

<style>
  aside { width: 320px; flex: none; display: flex; flex-direction: column; border-left: 1px solid var(--exa-rule); background: var(--exa-surface); }
  header { display: flex; justify-content: space-between; align-items: center; padding: 16px 16px 10px; }
  .switch { display: flex; gap: 2px; }
  .switch button { padding: 3px 9px; border: 0; border-radius: 7px; background: none; color: var(--exa-muted); font: inherit; font-size: 12px; cursor: pointer; }
  .switch button.on { background: var(--exa-stock); color: var(--exa-text); }
  form { padding: 0 16px 12px; border-bottom: 1px solid var(--exa-rule); }
  textarea {
    width: 100%; box-sizing: border-box; resize: vertical; padding: 10px 12px; border: 0; border-radius: 10px; background: var(--exa-stock);
    color: var(--exa-text); font: inherit; font-size: 13.5px; line-height: 1.45; outline: none; box-shadow: inset 0 0 0 1px transparent;
  }
  textarea:focus { box-shadow: inset 0 0 0 1.5px var(--exa-accent); }
  .chips { display: grid; gap: 4px; margin-top: 8px; }
  .chip { display: flex; gap: 6px; align-items: baseline; min-width: 0; padding: 4px 4px 4px 8px; border-radius: 8px; background: var(--exa-stock); font-size: 12px; color: var(--exa-body); }
  .chip b { flex: none; font-weight: 600; color: var(--exa-accent); }
  .chip .t { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chip button { margin-left: auto; flex: none; padding: 0 6px; border: 0; border-radius: 6px; background: none; color: var(--exa-muted); font: inherit; cursor: pointer; }
  .chip button:hover { background: var(--exa-hover); color: var(--exa-text); }
  .mark { padding: 5px 10px; border: 0; border-radius: 8px; background: var(--exa-stock); color: var(--exa-text); font: inherit; font-size: 12.5px; cursor: pointer; }
  .mark.on { background: var(--exa-accent); color: var(--exa-surface); }
  .row { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
  .hint { font-size: 11.5px; color: var(--exa-muted); }
  .add { padding: 6px 14px; border: 0; border-radius: 9px; background: var(--exa-accent); color: var(--exa-surface); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .add:disabled { opacity: 0.4; cursor: default; }
  .about { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 12px; color: var(--exa-muted); }
  .about select { flex: 1; min-width: 0; padding: 4px 6px; border: 0; border-radius: 7px; background: var(--exa-stock); color: var(--exa-text); font: inherit; font-size: 12.5px; cursor: pointer; }
  .list { overflow: auto; padding: 4px 16px 24px; display: grid; gap: 6px; align-content: start; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .here { padding: 10px; margin: 0 -10px 6px; border-radius: 14px; background: var(--exa-accent-soft); }
  h3, summary { display: flex; gap: 6px; align-items: baseline; margin: 6px 0 8px; font-size: 12.5px; font-weight: 600; color: var(--exa-text); }
  summary { cursor: pointer; list-style: none; padding-top: 8px; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: "▾"; color: var(--exa-muted); font-size: 10px; width: 10px; }
  details:not([open]) summary::before { content: "▸"; }
  .layer { font-weight: 500; color: var(--exa-muted); }
  .layer:empty { display: none; }
  h3 span, .count { margin-left: auto; font-weight: 500; color: var(--exa-muted); font-variant-numeric: tabular-nums; }
  .empty { margin: 0; padding: 24px 8px; text-align: center; color: var(--exa-muted); font-size: 13px; }
</style>
