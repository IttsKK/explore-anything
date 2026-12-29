<script lang="ts">
  import { BEAT, draggable, fadeIn, minHit, type ComponentContext, type Point } from "@explore/kit-core";
  import { headPath, shaftPath } from "./arrows.ts";
  import { alongSurface, launchFrom, launchWords, tiltTo } from "./drag.ts";
  import { handlesOf, launchArrow } from "./handles.ts";
  import type { Setup } from "./setup.ts";
  import type { WorldState } from "./spec.ts";
  import type { Mapper } from "./view.ts";

  /**
   * What the learner can drag: the tip of a body's launch arrow, a body's start,
   * or a ramp's high end. Each edits the start of the run, so a grab sends time
   * back to 0 first. Every handle also works from the keyboard.
   */
  let {
    s,
    setup,
    m,
    perV,
    ctx,
    delay,
    grab,
    release,
  }: {
    s: WorldState;
    setup: Setup;
    m: Mapper;
    perV: number;
    ctx: ComponentContext;
    /** When each part fades in: on the opening, at its beat; later, at once. */
    delay: (beat: number) => number;
    grab: (kind: "launch" | "place" | "angle", id: string) => void;
    release: (summary: string) => void;
  } = $props();

  const shown = $derived(handlesOf(s, ctx));
  const launchers = $derived(shown.launchers);
  const placers = $derived(shown.placers);
  const tilters = $derived(shown.tilters);
  const start = (id: string) => setup.bodies.find((b) => b.id === id)!;
  const name = (b: { id: string; label?: string | undefined }) => b.label ?? b.id;

  const patchBody = (id: string, patch: Record<string, number>) => ({ bodies: s.bodies.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  const patchSurface = (id: string, patch: Record<string, number>) => ({ surfaces: s.surfaces.map((f) => (f.id === id ? { ...f, ...patch } : f)) });

  function launch(id: string, p: Point) {
    const b = start(id);
    ctx.change(patchBody(id, launchFrom((p.x - m.px(b.x)) / perV, -(p.y - m.py(b.y)) / perV)));
  }
  function place(id: string, p: Point) {
    const w = s.bodies.find((b) => b.id === id)!;
    const f = w.on ? setup.surfaces.find((x) => x.id === w.on) : undefined;
    if (f) ctx.change(patchBody(id, { at: alongSurface(f, m.mx(p.x), m.my(p.y)) }));
    else ctx.change(patchBody(id, { x: round2(m.mx(p.x)), y: Math.max(minY(id), round2(m.my(p.y))) }));
  }
  function tilt(id: string, p: Point) {
    const f = setup.surfaces.find((x) => x.id === id)!;
    ctx.change(patchSurface(id, { angle: tiltTo(f, m.mx(p.x), m.my(p.y)) }));
  }
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const minY = (id: string) => {
    const b = start(id);
    return setup.ground ? setup.ground.y + b.h / 2 : -Infinity;
  };

  const launchSummary = (id: string) => {
    const w = s.bodies.find((b) => b.id === id)!;
    return `Launched the ${name(w)} at ${launchWords(w.vx, w.vy)}.`;
  };
  const placeSummary = (id: string) => {
    const w = s.bodies.find((b) => b.id === id)!;
    return w.on ? `Moved the ${name(w)} to ${round2(w.at ?? 0)} m along the ${w.on}.` : `Moved the ${name(w)}'s start to (${round2(w.x)}, ${round2(w.y ?? 0)}) m.`;
  };
  const tiltSummary = (id: string) => `Tilted the ${s.surfaces.find((f) => f.id === id)?.label ?? id} to ${s.surfaces.find((f) => f.id === id)?.angle}°.`;

  /** Arrow keys nudge (Shift for ×10); each press is its own settled change. */
  function nudge(e: KeyboardEvent, kind: "launch" | "place" | "angle", id: string) {
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!dir) return;
    e.preventDefault();
    const k = e.shiftKey ? 10 : 1;
    grab(kind, id);
    if (kind === "launch") {
      const w = s.bodies.find((b) => b.id === id)!;
      ctx.change(patchBody(id, { vx: round2(w.vx + dir[0]! * 0.1 * k), vy: round2(w.vy + dir[1]! * 0.1 * k) }), launchSummary(id));
    } else if (kind === "angle") {
      const f = s.surfaces.find((x) => x.id === id)!;
      ctx.change(patchSurface(id, { angle: Math.max(-90, Math.min(90, (f.angle ?? 0) + (dir[0]! || dir[1]!) * k)) }), tiltSummary(id));
    } else {
      const w = s.bodies.find((b) => b.id === id)!;
      if (w.on) ctx.change(patchBody(id, { at: Math.max(0, round2((w.at ?? 0) + (dir[0]! || dir[1]!) * 0.05 * k)) }), placeSummary(id));
      else ctx.change(patchBody(id, { x: round2(w.x + dir[0]! * 0.05 * k), y: Math.max(minY(id), round2((w.y ?? 0) + dir[1]! * 0.05 * k)) }), placeSummary(id));
    }
    release("");
  }

  const handle = (kind: "launch" | "place" | "angle", id: string, move: (id: string, p: Point) => void, summary: (id: string) => string) => ({
    start: () => grab(kind, id),
    move: (p: Point) => move(id, p),
    end: () => {
      const text = summary(id);
      ctx.change({}, text);
      release(text);
    },
  });
</script>

{#each launchers as w (w.id)}
  {@const a = launchArrow(setup, w.id, w.vx, w.vy, m, perV)}
  <g class="launch" use:fadeIn={{ delay: delay(BEAT.derived) }}>
    {#if Math.hypot(a.x1 - a.x0, a.y1 - a.y0) > 4}
      <path class="shaft" d={shaftPath(a, 9)} />
      <path class="head" d={headPath(a, 9)} />
    {/if}
    <g class="handle" role="slider" tabindex="0" aria-label="Launch velocity of {name(w)}" aria-valuetext={launchWords(w.vx, w.vy)} aria-valuenow={Math.hypot(w.vx, w.vy)}
      transform="translate({a.x1.toFixed(1)} {a.y1.toFixed(1)})" use:draggable={handle("launch", w.id, launch, launchSummary)} onkeydown={(e) => nudge(e, "launch", w.id)}>
      <circle class="hit" use:minHit={16} />
      <circle class="ring" r="10" />
      <circle class="dot" r="5.5" />
    </g>
  </g>
{/each}

{#each placers as w (w.id)}
  {@const b = start(w.id)}
  <g use:fadeIn={{ delay: delay(BEAT.derived) }}>
    <g class="handle place" role="slider" tabindex="0" aria-label="Start of {name(w)}" aria-valuenow={w.on ? (w.at ?? 0) : w.x} transform="translate({m.px(b.x).toFixed(1)} {m.py(b.y).toFixed(1)})"
      use:draggable={handle("place", w.id, place, placeSummary)} onkeydown={(e) => nudge(e, "place", w.id)}>
      <circle class="hit" use:minHit={Math.max(16, (b.w * m.k) / 2 + 4)} />
      <circle class="ring" r={Math.max(9, (Math.max(b.w, b.h) * m.k) / 2 + 5)} />
    </g>
  </g>
{/each}

{#each tilters as f (f.id)}
  {@const e = setup.surfaces.find((x) => x.id === f.id)!}
  <g use:fadeIn={{ delay: delay(BEAT.derived) }}>
    <g class="handle" role="slider" tabindex="0" aria-label="Angle of {f.label ?? f.id}" aria-valuenow={f.angle} aria-valuetext="{f.angle}°" transform="translate({m.px(e.bx).toFixed(1)} {m.py(e.by).toFixed(1)})"
      use:draggable={handle("angle", f.id, tilt, tiltSummary)} onkeydown={(ev) => nudge(ev, "angle", f.id)}>
      <circle class="hit" use:minHit={16} />
      <circle class="ring" r="10" />
      <circle class="dot" r="5.5" />
    </g>
  </g>
{/each}

<style>
  .shaft { fill: none; stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); stroke-linecap: round; }
  .head { fill: var(--exa-accent); }
  .handle { cursor: grab; outline: none; }
  .hit { fill: transparent; }
  .ring { fill: color-mix(in srgb, var(--exa-accent) 16%, transparent); stroke: var(--exa-accent); stroke-width: 1.5; transition: r 0.15s var(--exa-ease-out); }
  .dot { fill: var(--exa-accent); stroke: var(--exa-stock); stroke-width: 1.5; }
  .place .ring { fill: none; stroke-dasharray: 3 3; }
  .handle:not(.place):hover .ring, .handle:not(.place):focus-visible .ring { r: 12px; }
  .place:hover .ring, .place:focus-visible .ring { stroke-dasharray: none; }
  .handle:focus-visible .ring { stroke-width: 2.5; }
</style>
