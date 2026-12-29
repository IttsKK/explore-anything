<script lang="ts">
  import { BEAT, draggable, drawIn, fadeIn, fadeOut, land, minHit, type ComponentProps } from "@explore/kit-core";
  import { wordPart } from "./beats.ts";
  import { untrack } from "svelte";
  import { kindName } from "../shared/kinds.ts";
  import { angleOfView, depthOfField, lens, spot } from "../shared/optics.ts";
  import { rayTone } from "../shared/schema.ts";
  import { apertureText, distanceText, spotText } from "../shared/stops.ts";
  import CloseUp from "./CloseUp.svelte";
  import { cone, layout } from "./geometry.ts";
  import Icon from "./Icon.svelte";
  import { opticsFacts } from "./facts.ts";
  import { placeWords, type Word } from "./labels.ts";
  import type { OpticsDisplay, OpticsState } from "./spec.ts";

  let { state: s, display, ctx }: ComponentProps<OpticsState, OpticsDisplay> = $props();
  const fixed = untrack(() => ctx);
  const uid = fixed.id.replace(/\W/g, "_");
  const enter = fixed.enterDelay;

  let w = $state(0);
  let h = $state(0);
  const Lay = $derived(w > 0 && h > 0 ? layout(w, h, s.focalMax, display.closeUp) : undefined);
  const L = $derived(lens(s.camera));
  const lensX = $derived(Lay ? Lay.lensAt(L.v) : 0);
  const opening = $derived(Lay ? ((L.f / L.N) * Lay.q) / 2 : 0);
  // The lens is as big as this focal length's widest aperture (f/1.4, or wider if set).
  const glassHalf = $derived(Lay ? Math.min(Lay.lensHalf, Math.max(opening + 3, ((L.f / 1.4) * Lay.q) / 2 + 5, 14)) : 0);
  const half = $derived(Math.min(opening, glassHalf - 2));
  const rayIds = $derived(s.rays ?? s.subjects.slice(0, 3).map((x) => x.id));
  const rays = $derived(
    Lay
      ? rayIds.flatMap((id, i) => {
          const sub = s.subjects.find((x) => x.id === id);
          return sub ? [{ id, d: sub.distance, tone: rayTone(sub, i), cone: cone(Lay, L, sub.distance, half) }] : [];
        })
      : [],
  );
  const dof = $derived(depthOfField(L));
  const sensorHalf = $derived(Lay ? Math.max(3, (L.h * Lay.q) / 2) : 0);
  const fullHalf = $derived(Lay ? (24 * Lay.q) / 2 : 0);
  const focusM = $derived(L.s === Infinity ? Infinity : L.s / 1000);
  const fx = $derived(Lay ? Lay.xOf(focusM) : 0);
  const focusH = $derived(Lay ? Math.min(Math.max(Lay.lensHalf, 44) * 0.8, 48) : 0);

  // The angle of view: lines from the sensor's edges through the lens, out to the panel's edge.
  const wedge = $derived.by(() => {
    if (!Lay) return undefined;
    const slope = sensorHalf / (Lay.sensorX - lensX);
    const x0 = 2;
    const reach = lensX - x0;
    const up = Math.max(-2, Lay.axisY - slope * reach);
    const down = Math.min(h - 2, Lay.axisY + slope * reach);
    const xu = lensX - (Lay.axisY - up) / slope;
    const xd = lensX - (down - Lay.axisY) / slope;
    return { d: `M${Lay.sensorX} ${Lay.axisY - sensorHalf}L${xd} ${down}${xd > x0 ? `L${x0} ${down}L${x0} ${up}` : ""}L${xu} ${up}L${Lay.sensorX} ${Lay.axisY + sensorHalf}Z`, xu, up, xd, down };
  });

  $effect(() => {
    if (!Lay) return;
    ctx.publish(opticsFacts(L, s.subjects, dof));
  });

  // What the learner can move: only fields a drag will stick to.
  const canAperture = $derived(ctx.writable("camera.aperture"));
  const canFocus = $derived(ctx.writable("camera.focus"));
  const canMove = (id: string) => ctx.writable(`subjects.${id}.distance`);
  const setCamera = (patch: Partial<OpticsState["camera"]>, summary?: string) => ctx.change({ camera: { ...s.camera, ...patch } }, summary);
  const setDistance = (id: string, distance: number, summary?: string) =>
    ctx.change({ subjects: s.subjects.map((x) => (x.id === id ? { ...x, distance } : x)) }, summary);
  const widest = () => rays.map((r) => ({ r, mm: spot(L, r.d) })).sort((a, b) => b.mm - a.mm)[0];
  const apertureSummary = (N: number, before: number) => {
    const top = widest();
    const name = top ? (s.subjects.find((x) => x.id === top.r.id)?.label ?? kindName(s.subjects.find((x) => x.id === top.r.id)!.kind).toLowerCase()) : "";
    return `${N < before ? "Opened" : "Closed"} the aperture to ${apertureText(N)}${top ? ` (the ${name}'s blur spot ${spotText(top.mm)})` : ""}`;
  };
  const clampN = (N: number) => Math.min(32, Math.max(0.95, N));
  let dragStart = 0;
  // Far subjects first, so a nearer icon stands in front (each keeps its entry order for timing).
  const drawOrder = $derived(s.subjects.map((sub, i) => ({ sub, i })).sort((a, b) => b.sub.distance - a.sub.distance));
  function apertureKey(e: KeyboardEvent) {
    const step = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 / Math.SQRT2 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? Math.SQRT2 : 0;
    if (!step) return;
    e.preventDefault();
    const N = clampN(s.camera.aperture * step);
    setCamera({ aperture: N }, apertureSummary(N, s.camera.aperture));
  }
  const distanceKey = (e: KeyboardEvent, now: number, set: (d: number) => void) => {
    const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? 1.1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 / 1.1 : 0;
    if (!step) return;
    e.preventDefault();
    set(Math.min(1000, Math.max(0.05, now * step)));
  };
  const focusText = (d: number) => `Focused at ${distanceText(d)}`;

  // Words, placed clear of rays, handles and each other.
  const previous = new Map<string, number>();
  const words = $derived.by(() => {
    if (!Lay || !display.labels) return new Map();
    const ws: Word[] = [];
    const icons = s.subjects.map((x) => ({ x, at: Lay.xOf(x.distance) }));
    icons.forEach(({ x, at }, i) => ws.push({ id: `s:${x.id}`, text: x.label ?? kindName(x.kind), size: 12.5, priority: 1 + i * 0.01, near: { l: at - 8, t: Lay.axisY - 30, r: at + 8, b: Lay.axisY }, first: [{ x: at, y: Lay.axisY - 40 }] }));
    ws.push({ id: "lens", text: `${Math.round(L.f)} mm`, size: 12, priority: 2, near: { l: lensX - 8, t: Lay.axisY - glassHalf, r: lensX + 8, b: Lay.axisY + glassHalf }, first: [{ x: lensX, y: Lay.axisY + glassHalf + 14 }] });
    ws.push({ id: "fnum", text: apertureText(L.N), size: 12, priority: 2.1, near: { l: lensX - 4, t: Lay.axisY - glassHalf - 6, r: lensX + 4, b: Lay.axisY - glassHalf }, first: [{ x: lensX, y: Lay.axisY - glassHalf - 14 }] });
    if (display.angle && wedge) {
      // Just outside the wedge's lower edge, a little way out from the lens.
      const slope = sensorHalf / (Lay.sensorX - lensX);
      const along = [60, 95, 140, 40].map((k) => ({ x: lensX - k, y: Math.min(h - 10, Lay.axisY + slope * k + 12) }));
      ws.push({ id: "angle", text: `${Math.round(angleOfView(L))}°`, size: 12, priority: 3, optional: true, near: { l: lensX - 70, t: Lay.axisY + 4, r: lensX - 50, b: Lay.axisY + 12 }, first: along });
    }
    ws.push({ id: "focus", text: L.clamped ? `Closest focus ${distanceText(L.closest)}` : `focus ${distanceText(focusM)}`, size: 12, priority: 1.5, near: { l: fx - 7, t: Lay.axisY + 16, r: fx + 7, b: Lay.axisY + focusH + 7 }, first: [{ x: fx, y: Lay.axisY + focusH + 18 }] });
    const segments = rays.flatMap((r) => [
      [r.cone.from, { x: r.cone.lensX, y: Lay.axisY - r.cone.half }],
      [r.cone.from, { x: r.cone.lensX, y: Lay.axisY + r.cone.half }],
    ]) as [{ x: number; y: number }, { x: number; y: number }][];
    const rects = [
      ...icons.map(({ at }) => ({ l: at - 9, t: Lay.axisY - 28, r: at + 9, b: Lay.axisY + 2 })),
      ...(Lay.showTicks ? Lay.ticks.map((t) => ({ l: t.x - 9, t: Lay.axisY + 6, r: t.x + 9, b: Lay.axisY + 20 })) : []),
      { l: lensX - 7, t: Lay.axisY - glassHalf, r: lensX + 7, b: Lay.axisY + glassHalf },
      ...(Lay.closeUp ? [{ l: Lay.closeUp.cx - Lay.closeUp.r, t: Lay.closeUp.cy - Lay.closeUp.r - 18, r: Lay.closeUp.cx + Lay.closeUp.r + 4, b: Lay.closeUp.cy + Lay.closeUp.r + 18 }] : []),
    ];
    return placeWords(ws, { segments, rects, bounds: { l: 2, t: 2, r: w - 2, b: h - 2 } }, previous);
  });
  const labelOf = (id: string) => words.get(id);
  const textOf = (id: string): string => {
    if (id === "lens") return `${Math.round(L.f)} mm`;
    if (id === "fnum") return apertureText(L.N);
    if (id === "angle") return `${Math.round(angleOfView(L))}°`;
    if (id === "focus") return L.clamped ? `Closest focus ${distanceText(L.closest)}` : `focus ${distanceText(focusM)}`;
    const sub = s.subjects.find((x) => `s:${x.id}` === id);
    return sub ? (sub.label ?? kindName(sub.kind)) : "";
  };
</script>

<div class="optics" bind:clientWidth={w} bind:clientHeight={h}>
  {#if Lay}
    {@const ax = Lay.axisY}
    <svg viewBox="0 0 {w} {h}" role="img" aria-label="Ray diagram: {Math.round(L.f)} mm lens at {apertureText(L.N)}, focused at {distanceText(focusM)}">
      {#if display.angle && wedge}
        <path class="wedge" d={wedge.d} use:fadeIn={{ delay: enter + BEAT.derived }} />
      {/if}
      {#if display.depthOfField}
        {@const x0 = Lay.xOf(Math.min(dof.far, 1e6))}
        {@const x1 = Lay.xOf(dof.near)}
        <rect class="dof" x={Math.min(x0, x1)} y={ax - 13} width={Math.max(3, Math.abs(x1 - x0))} height="26" rx="6" use:fadeIn={{ delay: enter + BEAT.derived }} />
      {/if}
      <line class="axis" x1={Lay.infX - 4} x2={Lay.sensorX} y1={ax} y2={ax} use:drawIn={{ delay: enter + BEAT.frame, duration: 600 }} />
      {#if Lay.showTicks}
        {#each Lay.ticks as t (t.label)}
          <line class="tick" x1={t.x} x2={t.x} y1={ax - 3} y2={ax + 3} />
          <text class="tick-label num" x={t.x} y={ax + 14} use:fadeIn={{ delay: enter + BEAT.label }}>{t.label}</text>
        {/each}
      {/if}

      {#each rays as r (r.id)}
        <g class="cone t-{r.tone}" data-part="{r.id}-light" use:fadeIn={{ delay: enter + BEAT.derived, duration: 500 }} out:fadeOut>
          <path class="beam" d={r.cone.inbound} />
          <path class="beam" d={r.cone.outbound} />
        </g>
      {/each}

      <!-- The lens, its aperture blades, and the sensor. -->
      <g data-part="lens" use:fadeIn={{ delay: enter + BEAT.stroke }}>
        <path class="glass" d="M{lensX} {ax - glassHalf}Q{lensX + 6 + glassHalf * 0.22} {ax} {lensX} {ax + glassHalf}Q{lensX - 6 - glassHalf * 0.22} {ax} {lensX} {ax - glassHalf}Z" />
        <rect class="blade" x={lensX - 2.5} y={ax - glassHalf - 4} width="5" height={Math.max(0, glassHalf + 4 - half)} rx="2" />
        <rect class="blade" x={lensX - 2.5} y={ax + half} width="5" height={Math.max(0, glassHalf + 4 - half)} rx="2" />
        {#if L.h < 23.9}
          <rect class="full" x={Lay.sensorX + 4} y={ax - fullHalf} width="5" height={fullHalf * 2} rx="1.5" />
        {/if}
        <rect class="sensor" x={Lay.sensorX - 2} y={ax - sensorHalf} width="5" height={sensorHalf * 2} rx="1.5" />
      </g>
      {#each rays as r (r.id)}
        <line class="spot t-{r.tone}" data-part="{r.id}-light" x1={Lay.sensorX} x2={Lay.sensorX} y1={ax - Math.max(0.75, r.cone.spotHalf)} y2={ax + Math.max(0.75, r.cone.spotHalf)} />
      {/each}

      <!-- Focus: a dashed mark at the focusing distance. -->
      <g class="focus" data-part="focus" class:warn={L.clamped} use:fadeIn={{ delay: enter + BEAT.point }}>
        <line x1={fx} x2={fx} y1={ax - focusH} y2={ax + focusH} />
        {#if canFocus}
          <g
            class="handle"
            role="slider"
            tabindex="0"
            aria-label="Focus distance"
            aria-valuenow={focusM}
            use:draggable={{ move: (p) => setCamera({ focus: Lay.dOf(p.x) }), end: () => setCamera({ focus: s.camera.focus }, focusText(s.camera.focus)) }}
            onkeydown={(e) => distanceKey(e, Math.min(s.camera.focus, 1000), (d) => setCamera({ focus: d }, focusText(d)))}
          >
            <circle class="hit" cx={fx} cy={ax + focusH} use:minHit={12} />
            <circle class="ring" cx={fx} cy={ax + focusH} r="9" />
            <circle class="dot" cx={fx} cy={ax + focusH} r="5" />
          </g>
        {/if}
      </g>

      {#each drawOrder as { sub, i } (sub.id)}
        {@const x = Lay.xOf(sub.distance)}
        {@const tone = rayIds.includes(sub.id) ? rayTone(sub, rayIds.indexOf(sub.id)) : (sub.tone ?? "muted")}
        {@const movable = canMove(sub.id)}
        <g class="subject t-{tone}" class:movable transform="translate({x.toFixed(2)} {ax})" out:fadeOut>
          <g use:land={{ delay: enter + BEAT.point + i * 80 }} data-part={sub.id}>
            <Icon kind={sub.kind} />
            {#if movable}
              <g
                class="handle"
                role="slider"
                tabindex="0"
                aria-label="Distance of the {sub.label ?? sub.kind}"
                aria-valuenow={sub.distance}
                use:draggable={{ start: () => (dragStart = sub.distance), move: (p) => setDistance(sub.id, Lay.dOf(p.x)), end: () => setDistance(sub.id, sub.distance, `Moved the ${(sub.label ?? sub.kind).toLowerCase()} to ${distanceText(sub.distance)}`) }}
                onkeydown={(e) => distanceKey(e, sub.distance, (d) => setDistance(sub.id, d, `Moved the ${(sub.label ?? sub.kind).toLowerCase()} to ${distanceText(d)}`))}
              >
                <rect class="grab" x="-11" y="-30" width="22" height="34" />
                <circle class="grab" cy="-13" use:minHit={12} />
                <circle class="ring" r="7" />
                <circle class="dot" r="3.5" />
              </g>
            {/if}
          </g>
        </g>
      {/each}

      {#if canAperture}
        <g
          class="handle"
          role="slider"
          tabindex="0"
          aria-label="Aperture"
          aria-valuenow={s.camera.aperture}
          use:fadeIn={{ delay: enter + BEAT.point }}
          use:draggable={{ start: () => (dragStart = s.camera.aperture), move: (p) => setCamera({ aperture: clampN(L.f / ((2 * Math.max(0.5, ax - p.y)) / Lay.q)) }), end: () => setCamera({ aperture: s.camera.aperture }, apertureSummary(s.camera.aperture, dragStart)) }}
          onkeydown={apertureKey}
        >
          <circle class="hit" cx={lensX} cy={ax - half - 2} use:minHit={12} />
          <circle class="ring" cx={lensX} cy={ax - half - 2} r="9" />
          <circle class="dot" cx={lensX} cy={ax - half - 2} r="5" />
        </g>
      {/if}

      {#if Lay.closeUp}
        {@const c = Lay.closeUp}
        {@const dx = Lay.sensorX - c.cx}
        {@const dy = ax - c.cy}
        {@const k = c.r / Math.max(1, Math.hypot(dx, dy))}
        <g use:fadeIn={{ delay: enter + BEAT.derived + 150 }}>
          <circle class="look" cx={Lay.sensorX} cy={ax} r="6" />
          <line class="leader" x1={Lay.sensorX} y1={ax} x2={c.cx + dx * k} y2={c.cy + dy * k} />
          <CloseUp cx={c.cx} cy={c.cy} r={c.r} {L} {uid} q={Lay.q} rays={rays.map((r) => ({ id: r.id, d: r.d, tone: r.tone }))} />
        </g>
      {/if}

      {#each [...words.values()].filter((p) => !p.hidden) as p (p.id)}
        <text class="word" data-part={wordPart(p.id)} class:name={p.id.startsWith("s:")} class:warn={p.id === "focus" && L.clamped} x={p.x} y={p.y} dy="0.35em" use:fadeIn={{ delay: enter + BEAT.label }}>{textOf(p.id)}</text>
      {/each}
    </svg>
  {/if}
</div>

<style>
  .optics { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .wedge { fill: color-mix(in srgb, var(--exa-muted) 7%, transparent); stroke: var(--exa-faint); stroke-width: var(--exa-stroke-1); stroke-dasharray: 4 4; }
  .dof { fill: color-mix(in srgb, var(--exa-ok) 22%, transparent); }
  .axis { stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); }
  .tick { stroke: var(--exa-axis); stroke-width: var(--exa-stroke-1); }
  .tick-label { font-size: 11px; fill: var(--exa-muted); text-anchor: middle; dominant-baseline: middle; }
  .beam { fill: color-mix(in srgb, var(--tone) 12%, transparent); stroke: color-mix(in srgb, var(--tone) 75%, transparent); stroke-width: var(--exa-stroke-1); stroke-linejoin: round; }
  .glass { fill: color-mix(in srgb, var(--exa-accent) 10%, transparent); stroke: var(--exa-muted); stroke-width: var(--exa-stroke-2); }
  .blade { fill: var(--exa-ink); }
  .sensor { fill: var(--exa-ink); }
  .full { fill: none; stroke: var(--exa-muted); stroke-width: var(--exa-stroke-1); stroke-dasharray: 3 3; }
  .spot { stroke: var(--tone); stroke-width: 4px; stroke-linecap: round; }
  .focus line { stroke: var(--exa-ink); stroke-width: var(--exa-stroke-2); stroke-dasharray: 5 5; stroke-linecap: round; }
  .focus.warn line { stroke: var(--exa-warn); }
  .subject { color: var(--tone); }
  .handle { cursor: grab; outline: none; }
  .handle .ring { fill: var(--exa-stock); stroke: var(--exa-accent); stroke-width: var(--exa-stroke-2); transition: r 0.15s var(--exa-ease); }
  .handle .dot { fill: var(--exa-accent); }
  .handle:hover .ring, .handle:focus-visible .ring { stroke-width: 3px; }
  .grab, .handle .hit { fill: transparent; }
  .look { fill: none; stroke: var(--exa-muted); stroke-width: var(--exa-stroke-1); stroke-dasharray: 2 2; }
  .leader { stroke: var(--exa-faint); stroke-width: var(--exa-stroke-1); stroke-dasharray: 2 3; }
  .word { font-family: var(--exa-f-ui); font-size: 12px; font-weight: 600; fill: var(--exa-muted); text-anchor: middle; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }
  .word.name { font-size: 12.5px; fill: var(--exa-text); }
  .word.warn { fill: var(--exa-warn); }
</style>
