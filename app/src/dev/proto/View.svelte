<script lang="ts">
  import type { ComponentProps } from "@explore/kit-core";
  import type { ProtoState } from "./spec.ts";

  /**
   * Shows a prototype page and keeps it in step with the lesson: it gets the values (every
   * frame while they glide or play), which of them a drag can set, and the theme. It sends
   * back drags (set), numbers for goals (publish) and actions to record. Protocol: proto.js.
   */
  let { state: s, ctx }: ComponentProps<ProtoState> = $props();

  let frame = $state<HTMLIFrameElement>();
  // proto.frame publishes out.<name>; a concept kit's component publishes its numbers by name, like a built one.
  const prefix = $derived((s as { bare?: boolean }).bare ? "" : "out.");
  const [kit, ...rest] = $derived(s.src.split("/"));
  const url = $derived(`/__studio/kits/${kit}/idea/${rest.join("/")}`);
  const writable = $derived(Object.fromEntries(Object.keys(s.values).map((k) => [k, ctx.writable(`values.${k}`)])));
  const live = $derived(Object.fromEntries(Object.keys(s.values).map((k) => [k, ctx.isLive(`values.${k}`)])));

  function post() {
    const theme = frame?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined;
    frame?.contentWindow?.postMessage({ exa: "values", values: $state.snapshot(s.values), writable, live, theme }, location.origin);
  }
  $effect(post);
  // The page's theme can switch under it (the studio's Light/Dark): pass that on too.
  $effect(() => {
    const themed = frame?.closest("[data-theme]");
    if (!themed) return;
    const watch = new MutationObserver(post);
    watch.observe(themed, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  });

  function receive(e: MessageEvent) {
    if (!frame || e.origin !== location.origin) return;
    const m = e.data as { exa?: string; values?: Record<string, number | string | boolean>; summary?: string; name?: string };
    // A signal from another page on this lesson's stage (the shutter firing): pass it on, so the parts act together.
    if (m.exa === "signal" && e.source !== frame.contentWindow && (e.source as Window | null)?.parent === window) {
      frame.contentWindow?.postMessage({ exa: "signal", name: m.name }, location.origin);
      return;
    }
    if (e.source !== frame.contentWindow) return;
    if (m.exa === "ready") post();
    else if (m.exa === "set" && m.values) ctx.change({ values: { ...s.values, ...m.values } }, m.summary);
    else if (m.exa === "publish" && m.values) ctx.publish(Object.fromEntries(Object.entries(m.values).map(([k, v]) => [`${prefix}${k}`, v])));
    else if (m.exa === "record" && m.summary) ctx.record(m.summary);
  }
</script>

<svelte:window onmessage={receive} />
<iframe bind:this={frame} src={url} title={s.label ?? "Prototype"} onload={post}></iframe>

<style>
  iframe { flex: 1; width: 100%; height: 100%; min-height: 0; border: 0; display: block; background: transparent; }
</style>
