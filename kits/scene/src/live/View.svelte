<script lang="ts">
  import type { ComponentProps } from "@explore/kit-core";
  import { onMount, untrack } from "svelte";
  import { framePage, iconsIn, newKey, SANDBOX, seal, themeOf, type Range } from "./frame.ts";

  /**
   * A scene the agent wrote, in a sandboxed frame. This side only passes numbers and short
   * strings: the lesson's values in, what the scene measured and did out. The scene keeps
   * running while its code stays the same, so a jam made in one step is still there in the next.
   */
  let { state: s, ctx }: ComponentProps<{ code: string; wide?: boolean; params: Record<string, number>; ranges: Record<string, Range> }> = $props();

  let host: HTMLElement;
  let frame = $state<HTMLIFrameElement>();
  let page = $state("");
  let theme = $state("");
  let broken = $state(false);
  let key = "";
  /** The scene has started and hears messages. */
  let ready = $state(false);
  /** The learner has hold of a slider outside the picture. */
  let held = false;
  /** Held controls the scene listens for (exa.pad), so arrow keys work without clicking the picture first. */
  let keys: string[] = [];
  /** The scene takes letters (exa.typing). */
  let typing = false;
  const KEYS: Record<string, string> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down", Space: "space" };

  const code = $derived(s.code);
  $effect.pre(() => {
    void code;
    if (!host) return;
    untrack(() => void start());
  });

  async function start() {
    const mine = (key = newKey());
    ready = false;
    keys = [];
    typing = false;
    ctx.touring?.(false);
    ctx.calling?.(false);
    broken = false;
    theme = themeOf(host);
    const icons = await iconsIn(s.code);
    // Changed again, or gone, while they loaded.
    if (mine !== key || !host) return;
    page = framePage(s.code, { icons, key, values: { ...s.params }, ranges: $state.snapshot(s.ranges) as Record<string, Range>, ...(s.wide ? { wide: true } : {}) }, theme);
  }

  const tell = (msg: Record<string, unknown>) => frame?.contentWindow?.postMessage(msg, "*");
  // While the learner owes a guess, the picture's own buttons would give it away.
  const waiting = $derived(ctx.waiting?.() ?? false);
  const fixed = $derived(waiting && !Object.keys(s.params).some((n) => ctx.writable(`params.${n}`)));
  // Told before the new values, so an answer's reveal finds the picture free.
  $effect(() => {
    if (ready) tell({ type: "wait", buttons: waiting, parts: fixed, guess: ctx.guess?.() ?? 0 });
  });
  $effect(() => {
    // Also when a step begins with the same values.
    void s;
    const values = { ...s.params };
    if (ready) tell({ type: "values", values, learner: held, step: ctx.step?.() });
  });

  function hear(e: MessageEvent) {
    // Its origin is opaque, so who sent it is the check, not where from.
    if (!frame || e.source !== frame.contentWindow || e.data?.exa !== key) return;
    const m = e.data;
    if (m.type === "ready") {
      ready = true;
      if (document.documentElement.dataset.exaFilming) tell({ type: "filming", on: true });
    }
    else if (m.type === "out" && m.values && typeof m.values === "object") {
      const out: Record<string, number | null> = {};
      for (const [k, v] of Object.entries(m.values).slice(0, 24)) if (/^[a-zA-Z]\w{0,23}$/.test(k)) out[k] = typeof v === "number" && Number.isFinite(v) ? v : null;
      ctx.publish(out);
    } else if (m.type === "set" && typeof m.name === "string" && m.name in s.params && typeof m.value === "number" && Number.isFinite(m.value)) {
      ctx.change({ params: { ...s.params, [m.name]: m.value } }, m.done ? `Dragged ${m.name} to ${Math.round(m.value * 100) / 100} in the picture` : undefined);
    } else if (m.type === "keys" && Array.isArray(m.keys)) keys = m.keys.filter((k: unknown) => typeof k === "string");
    else if (m.type === "typing") typing = true;
    else if (m.type === "acted") ctx.acted?.();
    else if (m.type === "touring") ctx.touring?.(m.on === true);
    else if (m.type === "calling") ctx.calling?.(m.on === true);
    else if (m.type === "record" && typeof m.text === "string") ctx.record(m.text.slice(0, 120));
    else if (m.type === "pointer" && [m.x, m.y].every(Number.isFinite)) {
      const box = frame.getBoundingClientRect();
      dispatchEvent(new CustomEvent("exa:pointer", { detail: { x: box.x + m.x, y: box.y + m.y, down: m.down === true } }));
    } else if (m.type === "error") {
      console.error("[exa] scene:", String(m.message).slice(0, 300));
      if (!ready) broken = true;
    }
  }

  onMount(() => {
    seal();
    addEventListener("message", hear);
    void start();
    const onSlider = (e: Event) => e.target instanceof Element && !!e.target.closest('[role="slider"], input[type="range"]');
    const grab = (e: Event) => { if (onSlider(e) && !held) tell({ type: "hold", on: (held = true) }); };
    const drop = () => { if (held) tell({ type: "hold", on: (held = false) }); };
    const HOLD = ["pointerdown", "keydown"], DROP = ["pointerup", "pointercancel", "keyup"];
    const steer = (e: KeyboardEvent) => {
      const letter = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.key === "Backspace" ? e.key : "";
      if (typing && letter) {
        if (e.type !== "keydown" || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]"))) return;
        e.preventDefault();
        ctx.acted?.();
        return tell({ type: "typed", key: letter });
      }
      const k = KEYS[e.code];
      if (!k || !keys.includes(k)) return;
      const on = e.type === "keydown";
      // A slider, a field or the tabs keep their own keys; a focused button keeps the space bar.
      if (on && (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest(`input, textarea, select, [contenteditable], [role="slider"], [role="tablist"], [role="radiogroup"]${k === "space" ? ", button" : ""}`)))) return;
      if (on) e.preventDefault();
      if (on) ctx.acted?.();
      if (!e.repeat) tell({ type: "key", key: k, on });
    };
    // Pressing in the picture takes the focus there too: that isn't leaving.
    const away = () => { if (document.activeElement !== frame) for (const k of keys) tell({ type: "key", key: k, on: false }); };
    addEventListener("keydown", steer);
    addEventListener("keyup", steer);
    addEventListener("blur", away);
    // While a clip records, the scene says where the pointer is in it: the window can't see that.
    const filming = (e: Event) => tell({ type: "filming", on: (e as CustomEvent<boolean>).detail });
    addEventListener("exa:filming", filming);
    for (const n of HOLD) addEventListener(n, grab, true);
    for (const n of DROP) addEventListener(n, drop, true);
    // Light and dark: the window's own setting, or the system's.
    const restyle = () => {
      const next = themeOf(host);
      if (next !== theme) tell({ type: "theme", css: (theme = next) });
    };
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", restyle);
    const root = host.closest(".exa");
    const watch = new MutationObserver(restyle);
    if (root) watch.observe(root, { attributes: true, attributeFilter: ["data-theme", "class"] });
    return () => {
      ctx.touring?.(false);
      ctx.calling?.(false);
      removeEventListener("message", hear);
      removeEventListener("keydown", steer);
      removeEventListener("keyup", steer);
      removeEventListener("blur", away);
      removeEventListener("exa:filming", filming);
      for (const n of HOLD) removeEventListener(n, grab, true);
      for (const n of DROP) removeEventListener(n, drop, true);
      dark.removeEventListener("change", restyle);
      watch.disconnect();
    };
  });
</script>

<div class="scene" bind:this={host} class:ready>
  {#if broken}<p>This part couldn't be drawn.</p>{:else if page}
    <iframe bind:this={frame} srcdoc={page} sandbox={SANDBOX} allow="autoplay *" title="Interactive picture" style:color-scheme={/color-scheme:([^;]*)/.exec(theme)?.[1]}></iframe>
  {/if}
</div>

<style>
  .scene { flex: 1; min-height: 0; display: flex; opacity: 0; transition: opacity 0.35s var(--exa-ease-out); }
  .ready, .scene:has(p) { opacity: 1; }
  iframe { flex: 1; width: 100%; height: 100%; border: 0; background: transparent; }
  p { margin: auto; color: var(--exa-muted); font-size: 13px; }
</style>
