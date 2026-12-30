<script lang="ts">
  import { project } from "@explore/protocol";
  import { WorkspaceView, type WorkspaceRuntime } from "@explore/workspace";
  import gallery from "virtual:gallery";
  import Copy from "./Copy.svelte";
  import { fetchLesson, play } from "./player.ts";

  const base = import.meta.env.BASE_URL;
  /** The questions beside the live lesson: the gallery's first few. */
  const featured = gallery.slice(0, 5);
  const rest = gallery.slice(5);
  let on = $state(featured[0]);
  let runtime = $state.raw<WorkspaceRuntime>();
  let failed = $state(false);

  $effect(() => {
    const id = on?.id;
    if (!id) return;
    failed = false;
    fetchLesson(id)
      .then(play)
      .then((rt) => { if (on?.id === id) runtime = rt; })
      .catch((e) => { console.error("[exa]", e); failed = true; });
  });
</script>

<div class="page">
  <header>
    <span class="brand"><span class="spark" aria-hidden="true"></span>Explore Anything</span>
    <nav>
      <a href="#gallery">Lessons</a>
      <a href="#start">Get it</a>
      <a href={project.github}>GitHub</a>
    </nav>
  </header>

  <main>
    <section class="top">
      <h1>Your AI can teach you anything</h1>
      <p class="lead">Ask how something works. Your AI builds a picture for that question, usually in about a minute, and you find out by playing with it.</p>
    </section>

    <section class="live" aria-label="Try one">
      <div class="asks">
        <h2>Someone asked</h2>
        {#each featured as l (l.id)}
          <button class="ask" aria-pressed={on?.id === l.id} onclick={() => (on = l)}>{l.question}</button>
        {/each}
      </div>
      <div>
      <div class="window">
        {#if failed}<p class="note">This one wouldn't load. Pick another question.</p>
        {:else if runtime}{#key runtime}<WorkspaceView {runtime} />{/key}{/if}
      </div>
      {#if on}<p class="own"><a href="{base}play/{on.id}/">Open on its own page</a></p>{/if}
      </div>
    </section>

    <section id="start" class="start">
      <div>
        <h2>Ask your own</h2>
        <p>Explore Anything is free and open source. It adds the pictures to the AI you already use, and your lessons stay on your computer.</p>
      </div>
      <div class="install">
        {#if project.published}
          <div class="command"><code>{project.install}</code><Copy text={project.install} label="Copy" /></div>
        {:else}
          <p class="soon"><strong>Not released yet.</strong> Until it is, you can <a href="{project.github}#try-it-from-source">run it from source</a>.</p>
        {/if}
        <p>Needs Node 22. Tested with Claude Code and Codex. Setup also connects Cursor, Antigravity, VS Code and other agents, which we haven't tested yet.</p>
        <p>If it's useful, <a href={project.github}>star it on GitHub</a>. That's how other people find it.</p>
      </div>
    </section>

    <section id="gallery" class="gallery">
      <h2>More to play with</h2>
      <p class="lead">An AI made each of these for the question under it. We've checked them since, and had to correct facts or wording in more than half. They run here, with nothing to install.</p>
      <ul>
        {#each rest as l (l.id)}
          <li>
            <a href="{base}play/{l.id}/">
              <img src="{base}images/{l.id}.jpg" alt="" width="600" height="375" loading="lazy" />
              <span class="q">{l.question}</span>
              {#if l.by}<span class="by">from {l.by}</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
      <p class="add">Made a good one? <a href="{project.github}/issues/new?template=lesson.yml">Send it in</a> and we'll add it here.</p>
    </section>
  </main>

  <footer>
    <a href={project.github}>Source</a>
    <a href="{project.github}/blob/main/LICENSE">MIT license</a>
    <a href="{base}licenses.txt">Libraries and fonts</a>
    <a href="{project.github}/issues">Report a problem</a>
  </footer>
</div>

<style>
  .page { background: var(--exa-surface); min-height: 100vh; }
  header, main, footer { max-width: 1180px; margin: 0 auto; padding: 0 24px; }
  header { display: flex; align-items: center; justify-content: space-between; height: 64px; }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 750; font-size: 17px; }
  .spark { width: 9px; height: 9px; margin-left: 5px; border-radius: 50%; background: var(--exa-accent); box-shadow: 0 0 0 5px var(--exa-accent-soft); }
  nav { display: flex; gap: 22px; font-size: 14.5px; font-weight: 600; }
  nav a, footer a { text-decoration: none; padding: 10px 0; color: var(--exa-body); }
  nav a:hover, footer a:hover { color: var(--exa-accent); }
  h1 { margin: 0; font-size: clamp(34px, 5.4vw, 60px); line-height: 1.04; letter-spacing: -0.03em; font-weight: 780; text-wrap: balance; }
  h2 { margin: 0; font-size: 24px; letter-spacing: -0.015em; line-height: 1.2; font-weight: 750; }
  .lead { margin: 14px 0 0; max-width: 58ch; font-size: 18px; line-height: 1.5; color: var(--exa-body); text-wrap: pretty; }
  .top { padding: 36px 0 30px; }

  /* The live lesson is the page's argument: it gets the room, and the questions sit beside it. */
  .live { display: grid; grid-template-columns: 236px minmax(0, 1fr); gap: 28px; align-items: start; }
  .asks { display: grid; gap: 4px; }
  .asks h2 { font-size: 14px; letter-spacing: 0; color: var(--exa-muted); margin: 10px 0 6px 12px; }
  .ask { font: inherit; font-size: 16px; font-weight: 600; line-height: 1.3; text-align: left; padding: 11px 12px; border: 0; border-radius: 10px; background: none; color: var(--exa-body); cursor: pointer; }
  .ask:hover { background: var(--exa-stock); }
  .ask[aria-pressed="true"] { background: var(--exa-accent-soft); color: var(--exa-accent); }
  .window { height: min(620px, 82vh); border-radius: 18px; box-shadow: var(--exa-shadow); }
  .own { margin: 12px 4px 0; text-align: right; font-size: 14px; color: var(--exa-muted); }
  .note { padding: 40px; color: var(--exa-muted); }

  .start { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 48px; padding: 84px 0 76px; }
  .start p { font-size: 15.5px; line-height: 1.55; color: var(--exa-body); margin: 12px 0 0; max-width: 56ch; }
  .command { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 8px 8px 18px; border-radius: 14px; background: var(--exa-stock); }
  .start .soon { font-size: 18px; margin-top: 2px; }
  code { font: 600 16px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow-x: auto; white-space: nowrap; }

  .gallery { padding-bottom: 64px; }
  .gallery .lead { font-size: 16px; margin-top: 8px; }
  ul { list-style: none; margin: 28px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 30px 22px; }
  li a { display: grid; gap: 10px; text-decoration: none; }
  img { width: 100%; height: auto; display: block; border-radius: 14px; background: #f4f5f7; transition: transform 0.2s var(--exa-ease-out); }
  li a:hover img { transform: translateY(-3px); }
  .q { font-size: 16px; font-weight: 650; line-height: 1.35; text-wrap: balance; }
  .by { font-size: 13px; color: var(--exa-muted); margin-top: -6px; }
  .add { margin: 40px 0 0; font-size: 15.5px; color: var(--exa-body); }
  footer { display: flex; flex-wrap: wrap; gap: 6px 24px; padding-top: 18px; padding-bottom: 32px; font-size: 14px; border-top: 1px solid var(--exa-rule); }

  @media (max-width: 860px) {
    .live { grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .asks { display: flex; gap: 6px; overflow-x: auto; margin: 0 -24px; padding: 2px 24px; scrollbar-width: none; }
    .asks h2 { display: none; }
    .ask { flex: none; font-size: 14.5px; background: var(--exa-stock); }
    .start { grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 56px 0; }
  }
  @media (max-width: 520px) {
    header, main, footer { padding-left: 16px; padding-right: 16px; }
    .asks { margin: 0 -16px; padding: 2px 16px; }
    nav { gap: 16px; }
    .top { padding: 18px 0 20px; }
    .lead { font-size: 16.5px; }
    .window { height: 74vh; }
  }
  @media (prefers-reduced-motion: reduce) { img { transition: none; } }
</style>
