<script lang="ts">
  import { unpackLesson } from "@explore/engine";
  import { fetchFiled, filedIn, filedLink, playLink, project } from "@explore/protocol";
  import { WorkspaceView, type WorkspaceRuntime } from "@explore/workspace";
  import gallery from "virtual:gallery";
  import Copy from "./Copy.svelte";
  import { fetchLesson, play } from "./player.ts";

  /**
   * One lesson, filling the page: a gallery one (/play/<id>/), a file in someone's
   * repo or gist (/play/?gh=… or ?gist=…), or one carried by the link itself (/play/#…).
   */
  const base = import.meta.env.BASE_URL;
  const id = location.pathname.slice(base.length).split("/")[1] ?? "";
  const listed = gallery.find((l) => l.id === id);
  const filed = id ? undefined : filedIn(location.search);
  const author = filed?.query.replace(/^gh=/, "").replace(/^gist=(.*)\/.*/, "$1").split("/").slice(0, 2).join("/").replace(/@.*/, "");
  let packed = $state(id || filed ? "" : location.hash.slice(1));
  let runtime = $state.raw<WorkspaceRuntime>();
  let error = $state("");
  const link = $derived(id ? `${project.site}/play/${id}/` : filed ? filedLink(filed) : playLink(packed));
  const prompt = $derived(`Open this Explore Anything lesson with open_lesson (workspace: the link) so we can carry on from it: ${link}`);

  $effect(() => {
    const raw = id ? fetchLesson(id) : filed ? fetchFiled(filed) : packed ? unpackLesson(packed) : Promise.reject(new Error("This link has no lesson in it. The part after # carries it, so copy the whole link."));
    raw.then(play).then(
      (rt) => { runtime = rt; error = ""; },
      (e: Error) => { console.warn("[exa]", e); error = e.message || "This lesson couldn't be opened."; },
    );
  });
</script>

<!-- A second link pasted in the same tab only changes the part after #. -->
<svelte:window onhashchange={() => { if (!id && !filed) packed = location.hash.slice(1); }} />
<svelte:head>{#if !listed && runtime}<title>{runtime.workspace.title} · Explore Anything</title>{/if}</svelte:head>

<div class="page">
  <header>
    <a class="brand" href={base}><span class="spark" aria-hidden="true"></span>Explore Anything</a>
    <p class:asked={listed}>{#if listed}Asked: {listed.question}{:else}Made by someone's AI{#if author}, from {author} on GitHub{/if}. It can get things wrong.{/if}</p>
    {#if runtime}
      <span class="wide"><Copy quiet text={prompt} label="Continue in my AI" done="Prompt copied" /></span>
      <Copy quiet text={link} label="Copy link" />
    {/if}
    <a class="get" href="{base}#start">Get <span class="wide">Explore Anything</span><span class="short">it free</span></a>
  </header>
  <main>
    {#if error}
      <div class="error"><h1>Couldn't open this lesson</h1><p>{error}</p><a href={base}>See lessons that work</a></div>
    {:else if runtime}{#key runtime}<WorkspaceView {runtime} />{/key}{/if}
  </main>
</div>

<style>
  .page { height: 100dvh; display: flex; flex-direction: column; box-sizing: border-box; padding: 0 12px 12px; background: var(--exa-surface); }
  header { flex: none; display: flex; align-items: center; gap: 10px; height: 60px; padding: 0 6px; }
  .brand { display: flex; align-items: center; gap: 12px; padding: 10px 6px; font-weight: 750; font-size: 16px; text-decoration: none; white-space: nowrap; }
  .spark { width: 9px; height: 9px; margin-left: 5px; border-radius: 50%; background: var(--exa-accent); box-shadow: 0 0 0 5px var(--exa-accent-soft); }
  header p { flex: 1; min-width: 0; margin: 0 8px; font-size: 14px; color: var(--exa-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .get { display: grid; place-items: center; min-height: 40px; padding: 0 16px; border-radius: 10px; background: var(--exa-accent); color: var(--exa-on-accent) !important; font-size: 14px; font-weight: 650; text-decoration: none; white-space: nowrap; }
  main { flex: 1; min-height: 0; max-width: 1500px; width: 100%; margin: 0 auto; }
  .error { padding: 12vh 20px; text-align: center; }
  h1 { font-size: 24px; margin: 0 0 8px; }
  .error p { color: var(--exa-body); margin: 0 auto 18px; max-width: 46ch; line-height: 1.5; }
  .short { display: none; }
  .get { grid-auto-flow: column; gap: 0.3em; }
  /* A phone on its side: the lesson gets the height. */
  @media (max-height: 480px) {
    header { height: 46px; }
    .get, header :global(button) { min-height: 34px; }
  }
  @media (max-width: 720px) {
    .wide { display: none; }
    .short { display: inline; }
    .page { padding: 0 6px 6px; }
    header p { white-space: normal; font-size: 12px; line-height: 1.3; margin: 0 2px; max-height: 2.6em; }
    header { gap: 6px; }
    .brand { margin-right: auto; font-size: 15px; gap: 9px; }
    /* Whose lesson it is matters more here than our name does. */
    header:has(p:not(.asked)) .brand { font-size: 0; }
    .asked { display: none; }
  }
</style>
