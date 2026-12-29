<script lang="ts">
  import { ideaUrl, readSpec, type KitSummary } from "./api.ts";
  import { markdown } from "./markdown.ts";
  import type { Mark } from "./api.ts";
  import Marker from "./Marker.svelte";

  /** The kit's concept page (mockups and storyboard) and its written plan (SPEC.md). */
  let {
    kit,
    marking = false,
    mark,
    quote = $bindable(),
    view = $bindable("mockups"),
    onpick,
    oncancel,
  }: { kit: KitSummary; marking?: boolean; mark?: Mark | undefined; quote?: string | undefined; view?: "mockups" | "plan"; onpick: (m: Mark) => void; oncancel: () => void } = $props();

  /** Text the reviewer selects in the plan or the mockups, kept for their next note. */
  function grab(sel: Selection | null | undefined, within: Node | null | undefined) {
    if (!sel?.anchorNode || !within?.contains(sel.anchorNode)) return; // focus moved to the note box: keep the quote
    const text = sel.toString().replace(/\s+/g, " ").trim();
    quote = text ? text.slice(0, 300) : undefined;
  }
  $effect(() => {
    const on = () => grab(getSelection(), article);
    document.addEventListener("selectionchange", on);
    return () => document.removeEventListener("selectionchange", on);
  });
  function loaded() {
    const d = frame?.contentDocument;
    d?.addEventListener("selectionchange", () => grab(d.getSelection(), d.body));
    reveal();
  }


  let frame = $state<HTMLIFrameElement>();
  let article = $state<HTMLElement>();
  /** Set by go() before the view exists; scrolled to once it has loaded. */
  let pending: string | undefined;

  /** The document and scroller on show: the mockups page in its frame, or the plan. */
  function shown(): { doc: Document; top: number; height: number } | undefined {
    if (view === "plan" && article) {
      const r = article.getBoundingClientRect();
      return { doc: document, top: r.top, height: r.height };
    }
    const win = frame?.contentWindow;
    return win?.document.body ? { doc: win.document, top: 0, height: win.innerHeight } : undefined;
  }
  const headings = (doc: Document, within?: HTMLElement) => [...(within ?? doc).querySelectorAll<HTMLElement>("h1, h2, h3")].filter((h) => h.textContent?.trim());

  /** Where the reviewer is: mockups or plan, and the heading of the part in view. */
  export function where(): { item: string; section?: string } {
    const s = shown();
    if (!s) return { item: view };
    const line = s.top + s.height * 0.3;
    let section: string | undefined;
    for (const h of headings(s.doc, view === "plan" ? article : undefined)) {
      if (h.getBoundingClientRect().top <= line) section = h.textContent!.trim().slice(0, 80);
    }
    return { item: view, ...(section ? { section } : {}) };
  }

  /** Back to a note's place: the same view, scrolled to the same heading. */
  export function go(item: string | undefined, section: string | undefined) {
    if (item === "mockups" || item === "plan") view = item;
    pending = section;
    setTimeout(reveal, 60);
  }
  function reveal() {
    const s = shown();
    if (!pending || !s) return;
    const h = headings(s.doc, view === "plan" ? article : undefined).find((el) => el.textContent!.trim().startsWith(pending!));
    if (h) h.scrollIntoView({ block: "start", behavior: "smooth" });
    pending = undefined;
  }
  // Each kit opens on its mockups, or on its plan if it has no concept page yet.
  let opened: string | undefined;
  $effect(() => {
    if (kit.id === opened && (kit.idea || view === "plan")) return;
    opened = kit.id;
    view = kit.idea ? "mockups" : "plan";
  });
  let spec = $state("");
  $effect(() => {
    const id = kit.id;
    void readSpec(id).then((text) => {
      if (kit.id === id) spec = text;
    });
  });
</script>

<div class="concept">
  <div class="switch">
    <button class:on={view === "mockups"} onclick={() => (view = "mockups")}>Mockups</button>
    <button class:on={view === "plan"} onclick={() => (view = "plan")}>Plan</button>
  </div>
  {#if view === "mockups"}
    {#if kit.idea}
      <div class="page">
        <iframe src={ideaUrl(kit.id)} title="Concept" bind:this={frame} onload={loaded}></iframe>
        <Marker {frame} scale={1} {marking} {mark} {onpick} {oncancel} />
      </div>
    {:else}
      <p class="empty">No concept page yet. The builder writes it at <code>kits/{kit.id}/idea/index.html</code>: the memorable moment, a storyboard of mockups, everything on screen and what will confuse a first-timer.</p>
    {/if}
  {:else if spec}
    <article bind:this={article}>{@html markdown(spec)}</article>
  {:else}
    <p class="empty">No plan yet: <code>kits/{kit.id}/SPEC.md</code>.</p>
  {/if}
</div>

<style>
  .concept { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; }
  .switch { display: flex; gap: 4px; }
  .switch button { padding: 5px 12px; border: 0; border-radius: 8px; background: none; color: var(--exa-muted); font: inherit; font-size: 13px; cursor: pointer; }
  .switch button.on { background: var(--exa-stock); color: var(--exa-text); font-weight: 600; }
  .page { position: relative; flex: 1; min-height: 0; display: flex; border-radius: 12px; overflow: hidden; }
  iframe { flex: 1; border: 0; border-radius: 12px; background: var(--exa-surface); box-shadow: 0 0 0 1px var(--exa-rule); }
  .empty { margin: 40px auto; max-width: 440px; color: var(--exa-muted); line-height: 1.55; text-align: center; }
  article { overflow: auto; padding: 4px 8px 40px; max-width: 760px; line-height: 1.6; color: var(--exa-body); font-size: 14px; }
  article :global(h1), article :global(h2), article :global(h3) { color: var(--exa-text); line-height: 1.3; }
  article :global(h1) { font-size: 22px; margin: 8px 0 12px; }
  article :global(h2) { font-size: 17px; margin: 28px 0 8px; }
  article :global(h3) { font-size: 14.5px; margin: 20px 0 6px; }
  article :global(code) { font-size: 12.5px; padding: 1px 5px; border-radius: 5px; background: var(--exa-stock); }
  article :global(pre) { padding: 12px; border-radius: 10px; background: var(--exa-stock); overflow: auto; }
  article :global(pre code) { padding: 0; background: none; }
  article :global(table) { border-collapse: collapse; margin: 10px 0; font-size: 13px; }
  article :global(th), article :global(td) { padding: 6px 10px; border-bottom: 1px solid var(--exa-rule); text-align: left; vertical-align: top; }
  article :global(li) { margin: 3px 0; }
  code { font-size: 12.5px; }
</style>
