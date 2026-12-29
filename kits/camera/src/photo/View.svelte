<script lang="ts">
  import { BEAT, fadeIn, fadeOut, type ComponentProps } from "@explore/kit-core";
  import { untrack } from "svelte";
  import { kindName } from "../shared/kinds.ts";
  import { exposure, exposureGain, isSharp, lens, noise } from "../shared/optics.ts";
  import { Rack } from "../shared/rack.svelte.ts";
  import { distanceText } from "../shared/stops.ts";
  import { BACKDROP } from "./backdrops.ts";
  import { photoFacts } from "./facts.ts";
  import { grainOpacity, grainTile } from "./grain.ts";
  import Layer from "./Layer.svelte";
  import { afBracket, compose } from "./layers.ts";
  import Overlay from "./Overlay.svelte";
  import { paletteStyle } from "./palette.ts";
  import { meet } from "./project.ts";
  import type { PhotoDisplay, PhotoState } from "./spec.ts";
  import Strip from "./Strip.svelte";

  let { state: s, display, ctx }: ComponentProps<PhotoState, PhotoDisplay> = $props();

  let w = $state(0);
  let h = $state(0);

  // The photo is the largest 3:2 frame that fits above the strip; below 180 px tall the settings text goes.
  const stripH = $derived(display.settings || display.meter ? 32 : 0);
  const fit = $derived.by(() => {
    const room = Math.max(0, h - stripH);
    const W = Math.floor(Math.min(w, (room * 3) / 2));
    return { W, H: Math.round((W * 2) / 3) };
  });
  // The context is fixed for the life of the view.
  const fixed = untrack(() => ctx);
  const uid = fixed.id.replace(/\W/g, "_");

  const L = $derived(lens(s.camera));
  const light = $derived(s.light ?? BACKDROP[s.backdrop].light);
  const scene = $derived(fit.W > 0 ? compose({ camera: s.camera, subjects: s.subjects, backdrop: s.backdrop, light }, L, fit.W, fit.H) : undefined);
  const E = $derived(exposure(s.camera, light));
  const gain = $derived(exposureGain(E));
  const grain = $derived(grainOpacity(noise(s.camera, light)));
  const tile = grainTile();

  const sharp = (id: string) => {
    const sub = s.subjects.find((x) => x.id === id);
    return sub ? isSharp(L, sub.distance) : false;
  };
  const bracket = $derived(scene ? afBracket(scene, L, sharp) : undefined);
  const names = $derived(Object.fromEntries(s.subjects.map((x) => [x.id, (x.label ?? kindName(x.kind)).toLowerCase()])));
  const targets = $derived(
    scene
      ? scene.placed
          .map((at) => ({ at, box: meet(at.box, scene.frame) }))
          .filter((t): t is { at: (typeof t)["at"]; box: NonNullable<(typeof t)["box"]> } => t.box !== undefined)
          .sort((a, b) => b.at.distance - a.at.distance)
      : [],
  );

  // Publish only when something checkable changed.
  let published = "";
  $effect(() => {
    if (!scene) return;
    const facts = photoFacts(L, s.camera, light, s.subjects, scene.placed, scene.frame);
    const key = JSON.stringify(facts);
    if (key === published) return;
    published = key;
    ctx.publish(facts);
  });

  // Tap a subject to rack focus to it, where the lesson lets focus be set.
  const tappable = $derived(ctx.writable("camera.focus"));
  const rack = new Rack(fixed);
  $effect(() => rack.frame());
  $effect(() => () => rack.destroy());
  function focusOn(id: string) {
    const sub = s.subjects.find((x) => x.id === id);
    if (!sub || !tappable) return;
    const to = Math.max(sub.distance, L.closest);
    rack.start(Math.max(s.camera.focus, 0.05), to, `Focused on the ${names[id]} (${distanceText(to)})`, (focus) => ({ camera: { ...s.camera, focus } }));
  }

  const clampNote = $derived(L.clamped ? `Closest focus ${distanceText(L.closest)}` : undefined);
  const enter = fixed.enterDelay;
  // Things that arrive after the first draw land at their depth once the rest has settled.
  const born = performance.now();
  const late = () => performance.now() - born > 400;
</script>

<div class="photo-view" bind:clientWidth={w} bind:clientHeight={h}>
  {#if scene}
    <div class="frame-box" style:width="{fit.W}px" style:height="{fit.H}px" use:fadeIn={{ delay: enter, duration: 300 }}>
      <!-- The picture keeps its daylight colours in either theme: it's a photo of the world, not UI. -->
      <div class="exa picture" data-theme="light" style={paletteStyle} role="img" aria-label="Photo: {s.subjects.map((x) => names[x.id]).join(', ')}">
        <div class="develop" use:fadeIn={{ delay: enter + BEAT.stroke, duration: 700 }}>
          <div class="exposed" style:filter="brightness({gain.toFixed(4)})">
            {#key s.backdrop}
              <div class="backdrop" use:fadeIn={{ delay: late() ? 0 : enter + BEAT.stroke, duration: 400 }} out:fadeOut={{ duration: 400 }}>
                {#each scene.layers.filter((l) => l.key === "backdrop" || l.key.startsWith("ground")) as layer (layer.key)}
                  <Layer {layer} {uid} backdrop={s.backdrop} horizon={fit.H / 2} />
                {/each}
              </div>
            {/key}
            {#each scene.layers.filter((l) => l.key !== "backdrop" && !l.key.startsWith("ground")) as layer (layer.key)}
              <div class="depth" use:fadeIn={{ delay: late() ? 160 : 0, duration: 380, lift: late() ? 6 : 0 }} out:fadeOut>
                <Layer {layer} {uid} backdrop={s.backdrop} horizon={fit.H / 2} />
              </div>
            {/each}
          </div>
          {#if tile}
            <div class="grain" style:background-image="url({tile})" style:opacity={grain.toFixed(3)}></div>
          {/if}
        </div>
      </div>
      <Overlay W={fit.W} H={fit.H} {bracket} {targets} {tappable} {names} delay={enter + BEAT.point} onfocus={focusOn} />
      {#if clampNote}
        <div class="note" transition:fadeOut>{clampNote}</div>
      {/if}
    </div>
    {#if stripH}
      <div class="strip-box" use:fadeIn={{ delay: enter + BEAT.label }}>
        <Strip aperture={s.camera.aperture} shutter={s.camera.shutter} iso={s.camera.iso} exposure={E} settings={display.settings && h >= 180} meter={display.meter} width={fit.W} />
      </div>
    {/if}
  {/if}
</div>

<style>
  .photo-view { position: relative; flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .frame-box {
    position: relative; flex: none; border-radius: 8px; overflow: hidden;
    /* A hairline, so a black or white photo never melts into the panel. */
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--exa-ink) 16%, transparent);
  }
  .picture { position: absolute; inset: 0; overflow: hidden; background: var(--c-sky-low); }
  .develop, .exposed, .backdrop, .depth { position: absolute; inset: 0; }
  .exposed { isolation: isolate; will-change: filter; }
  .grain { position: absolute; inset: 0; mix-blend-mode: overlay; background-size: 160px 160px; pointer-events: none; }
  .note {
    position: absolute; left: 8px; bottom: 8px; padding: 3px 8px; border-radius: 999px;
    font-size: 12px; font-weight: 600; color: var(--exa-warn); background: var(--exa-raised); box-shadow: var(--exa-shadow);
  }
  .strip-box { flex: none; padding-top: 4px; }
</style>
