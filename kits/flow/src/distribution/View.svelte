<script lang="ts">
  import { fadeIn, land, type ComponentProps } from "@explore/kit-core";
  import { Glide } from "@explore/kit-core/ui";
  import { canvasMeasure } from "../chart/measure.ts";
  import Bar from "./Bar.svelte";
  import Pull from "./Pull.svelte";
  import { dotsAt, layout, levelY, slices } from "./layout.ts";
  import { columnScale, frame, holds, plan, total } from "./model.ts";
  import type { DistributionState } from "./spec.ts";
  import { columnDivider, moveDivider } from "./split.ts";
  import { amount, describe, published, splitSummary } from "./words.ts";

  let { state: s, ctx }: ComponentProps<DistributionState, Record<string, never>> = $props();

  let w = $state(0);
  let h = $state(0);
  let fonts = $state(0);
  const measure = canvasMeasure();
  if (typeof document !== "undefined") document.fonts?.ready.then(() => fonts++);

  // Numbers a step changes glide to their new values; live ones are drawn as they come.
  const glide = new Glide(520);
  $effect(() => () => glide.destroy());
  const end = $derived(s.rounds + 1);
  const targets = $derived.by(() => {
    const t: Record<string, number> = { pool: s.pool, spend: s.spend, at: s.at ?? end };
    for (const r of s.recipients) {
      t[`share.${r.id}`] = r.share;
      t[`spend.${r.id}`] = r.spend ?? s.spend;
      t[`earns.${r.id}`] = r.earns;
    }
    return t;
  });
  let drawn = false;
  /** The learner is dragging the split here: it follows the hand, with no glide behind it. */
  let dragging = $state(false);
  $effect(() => {
    glide.to(targets, drawn && !dragging);
    drawn = true;
  });
  const val = (key: string, path: string) => (ctx.isLive(path) ? targets[key]! : (glide.current[key] ?? targets[key]!));

  const P = $derived(
    plan({
      pool: val("pool", "pool"),
      shares: s.recipients.map((r) => val(`share.${r.id}`, `recipients.${r.id}.share`)),
      spend: s.recipients.map((r) => (r.spend === undefined ? val("spend", "spend") : val(`spend.${r.id}`, `recipients.${r.id}.spend`))),
      earns: s.recipients.map((r) => val(`earns.${r.id}`, `recipients.${r.id}.earns`)),
      rounds: s.rounds,
    }),
  );
  const F = $derived(frame(P, s.at === undefined ? val("at", "rounds") : val("at", "at")));
  const held = $derived(holds(F));

  let sent = "";
  $effect(() => {
    const v = published(s, P, F);
    const json = JSON.stringify(v);
    if (json === sent) return;
    sent = json;
    ctx.publish(v);
  });

  const L = $derived.by(() => {
    void fonts;
    if (w <= 0 || h <= 0) return undefined;
    return layout({ w, h, labels: s.recipients.map((r) => r.label), via: s.rounds > 0 ? s.via : undefined, measure });
  });
  // One scale for every column, full = the whole pool: moving the split never rescales them.
  const scale = $derived(columnScale(P));
  const levels = $derived(L ? held.map((v) => levelY(L, v, scale)) : []);
  const dots = $derived(L ? dotsAt(L, P, F, levels) : []);
  const sl = $derived(L ? slices(L, P.shares) : []);
  const parts = $derived(
    s.recipients.map((r, i) => ({ id: r.id, tone: r.tone, x0: sl[i]?.x0 ?? 0, x1: sl[i]?.x1 ?? 0, share: P.shares[i]!, full: P.pool * P.shares[i]! > 0 ? F.poolLeft[i]! / (P.pool * P.shares[i]!) : 0 })),
  );

  // Dividers the learner can drag: a side can move if its share is a plain number or a bare value.
  const side = (i: number) => {
    const path = `recipients.${s.recipients[i]!.id}.share`;
    return { w: s.recipients[i]!.share, writable: ctx.writable(path), live: ctx.isLive(path) };
  };
  const dividers = $derived(
    sl.slice(0, -1).flatMap((x, i) => {
      const a = side(i);
      const b = side(i + 1);
      return (a.writable && (a.live || !b.live)) || (b.writable && (b.live || !a.live)) ? [{ i, x: x.x1, text: splitSummary(s, P) }] : [];
    }),
  );
  const weights = $derived(s.recipients.map((r) => r.share));
  function setDivider(i: number, x: number, summary = false) {
    if (!L) return;
    const T = weights.reduce((a, b) => a + b, 0);
    const before = weights.slice(0, i).reduce((a, b) => a + b, 0);
    const next = moveDivider((x - L.bar.x) / L.bar.w, before, side(i), side(i + 1), T || 1);
    // State patches are merged at the top level: send the recipients whole, with the new shares.
    const share = (k: number) => (k === i ? next.a : k === i + 1 ? next.b : undefined);
    const patch = { recipients: s.recipients.map((r, k) => (share(k) === undefined ? r : { ...r, share: share(k)! })) };
    if (!summary) ctx.change(patch);
    else ctx.change(patch, splitSummary(s, P));
  }
  const release = (i: number) => {
    dragging = false;
    setDivider(i, sl[i]!.x1, true);
  };
  function nudge(i: number, by: number) {
    if (!L) return;
    const T = weights.reduce((a, b) => a + b, 0) || 1;
    const cum = weights.slice(0, i + 1).reduce((a, b) => a + b, 0) / T;
    const x = L.bar.x + Math.max(0, Math.min(1, Math.round(cum * 20 + by) / 20)) * L.bar.w;
    setDivider(i, x, true);
  }

  // With two recipients and the columns showing the split itself (no spending rounds, all
  // handed out), each column is a handle too: pull one up and the other goes down by as much.
  const pulls = $derived(s.recipients.length === 2 && s.rounds === 0 && F.at >= 1 && dividers.some((d) => d.i === 0));
  const pairText = $derived(s.recipients.map((r, i) => `${r.label} ${amount(held[i]!, s)}`).join(", "));
  function pullTo(i: number, y: number, summary = false) {
    if (!L) return;
    const T = weights.reduce((a, b) => a + b, 0) || 1;
    const room = weights[0]! + weights[1]!;
    const want = (L.bottom - y) / (L.bottom - L.top);
    setDivider(0, L.bar.x + columnDivider(want, i === 0 ? "a" : "b", 0, room, T) * L.bar.w, summary);
  }
  function pullNudge(i: number, by: number) {
    // Steps of a twentieth of the pool, like the divider's keys.
    const level = Math.round(P.shares[i]! * 20 + by) / 20;
    if (!L) return;
    pullTo(i, L.bottom - Math.max(0, Math.min(1, level)) * (L.bottom - L.top), true);
  }

  const rounds = $derived(s.rounds > 0);
  const flowing = $derived(F.hop > 0 && F.f > 0 && F.f < 1);
  const base = $derived(ctx.enterDelay);
  const head = $derived(L ? Math.max(0, L.w - 24 - measure(s.label, 14, 650) - 60) : 0);
</script>

<div class="distribution" bind:clientWidth={w} bind:clientHeight={h}>
  {#if L}
    <svg viewBox="0 0 {w} {h}" role="img" aria-label={describe(s, P, F)}>
      <defs>
        {#each L.cols as c, i (s.recipients[i]?.id ?? i)}
          <clipPath id="{ctx.id}-col-{i}"><rect x={c.x} y={L.top} width={c.w} height={L.bottom - L.top} rx="6" /></clipPath>
        {/each}
      </defs>

      <g class="head" use:fadeIn={{ delay: base }}>
        <text class="name" x={L.bar.x} y="16">{s.label}<tspan class="num" dx="8">{amount(P.pool, s)}</tspan></text>
        {#if rounds && head > 70}
          <text class="total" x={L.w - 12} y="16">received <tspan class="num">{amount(total(F), s)}</tspan>{#if head > 120 && total(F) > 0}<tspan class="times" dx="6">×{(P.pool > 0 ? total(F) / P.pool : 0).toFixed(1)}</tspan>{/if}</text>
        {/if}
      </g>

      <g use:fadeIn={{ delay: base + 120 }}>
        <Bar {L} {parts} {dividers} move={(i, x) => ((dragging = true), setDivider(i, x))} end={release} {nudge} />
      </g>


      {#each s.recipients as r, i (r.id)}
        {@const c = L.cols[i]!}
        {@const k = levelY(L, F.kept[i]!, scale)}
        <g data-part={r.id}>
          <g class="col t-{r.tone}" use:land={{ delay: base + 200 + i * 70 }}>
            <g clip-path="url(#{ctx.id}-col-{i})">
              <rect class="kept" class:only={!rounds} x={c.x} y={k} width={c.w} height={Math.max(0, L.bottom - k)} />
              <rect class="fresh" class:only={!rounds} x={c.x} y={levels[i]} width={c.w} height={Math.max(0, k - levels[i]!)} />
            </g>
            <rect class="case" x={c.x} y={L.top} width={c.w} height={L.bottom - L.top} rx="6" />
            {#each c.lines as line, j (j)}
              <text class="label" x={c.cx} y={L.labelY + 8 + j * 16}>{line}</text>
            {/each}
          </g>
        </g>
      {/each}

      {#if pulls}
        {#each s.recipients as r, i (r.id)}
          <Pull
            {L}
            c={L.cols[i]!}
            level={levels[i]!}
            label={r.label}
            text={pairText}
            now={P.shares[i]! * 100}
            tone={r.tone}
            move={(y) => ((dragging = true), pullTo(i, y))}
            end={() => ((dragging = false), pullTo(i, levels[i]!, true))}
            nudge={(by) => pullNudge(i, by)}
          />
        {/each}
      {/if}

      {#if rounds && L.legendY > 0}
        <g class="key" use:fadeIn={{ delay: base + 500 }}>
          <rect class="sw fresh" x={L.bar.x} y={L.legendY - 5} width="10" height="10" rx="2" />
          <text x={L.bar.x + 15} y={L.legendY} dy="0.35em">new</text>
          <rect class="sw kept" x={L.bar.x + 52} y={L.legendY - 5} width="10" height="10" rx="2" />
          <text x={L.bar.x + 67} y={L.legendY} dy="0.35em">{s.kept}</text>
        </g>
      {/if}

      <g class="dots">
        {#each dots as d (d.key)}
          <circle cx={d.x} cy={d.y} r={L.dot} opacity={d.o} />
        {/each}
      </g>

      {#each s.recipients as r, i (r.id)}
        <g data-part={r.id}>
          <text class="held num" x={L.cols[i]!.cx} y={L.top - 7} use:fadeIn={{ delay: base + 320 + i * 70 }}>{amount(held[i]!, s)}</text>
        </g>
      {/each}

      {#if L.hub}
        <g data-part="hub">
          <g class="hub" class:on={flowing} use:land={{ delay: base + 260 }}>
            <rect x={L.hub.x - L.hub.w / 2} y={L.hub.y - 12} width={L.hub.w} height="24" rx="12" />
            <text x={L.hub.x} y={L.hub.y} dy="0.35em">{s.via}<tspan class="num" dx="6">{amount(F.spent, s)}</tspan></text>
          </g>
        </g>
      {/if}
    </svg>
  {/if}
</div>

<style>
  .distribution { position: relative; flex: 1; min-height: 0; width: 100%; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
  text { font-family: var(--exa-f-ui); pointer-events: none; }
  .num { font-family: var(--exa-f-num); font-variant-numeric: tabular-nums; }

  .name { font-size: 14px; font-weight: 650; fill: var(--exa-text); }
  .name .num { font-weight: 650; fill: var(--exa-accent); }
  .total { font-size: 12px; font-weight: 550; fill: var(--exa-muted); text-anchor: end; }
  .total .num { font-size: 13px; font-weight: 650; fill: var(--exa-text); }
  .times { font-family: var(--exa-f-num); font-weight: 650; fill: var(--exa-accent); }

  .hub rect { fill: var(--exa-surface); stroke: var(--exa-faint); stroke-width: var(--exa-stroke-1); transition: stroke 200ms; }
  .hub.on rect { stroke: var(--exa-accent); }
  .hub text { font-size: 12px; font-weight: 600; fill: var(--exa-text); text-anchor: middle; }
  .hub .num { fill: var(--exa-accent); }

  .case { fill: none; stroke: var(--exa-rule); stroke-width: var(--exa-stroke-1); }
  .kept { fill: var(--tone); fill-opacity: 0.2; }
  .kept.only { fill-opacity: 0.55; }
  .fresh { fill: var(--exa-accent); fill-opacity: 0.85; }
  .fresh.only { fill: var(--tone); fill-opacity: 0.55; }
  .held { font-size: 12.5px; font-weight: 650; fill: var(--exa-text); text-anchor: middle; paint-order: stroke; stroke: var(--exa-stock); stroke-width: 4px; stroke-linejoin: round; }
  .label { font-size: 13px; font-weight: 600; fill: var(--exa-text); text-anchor: middle; }

  .key text { font-size: 11.5px; font-weight: 550; fill: var(--exa-muted); }
  .sw.kept { fill: var(--exa-text); }
  .dots circle { fill: var(--exa-accent); stroke: var(--exa-stock); stroke-width: 1; }
</style>
