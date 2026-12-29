<script lang="ts">
  import { formatLive, formatNumber, type ScopeModel } from "@explore/engine";
  import { choiceName, stepOf } from "@explore/protocol";
  import { Segmented, Slider, Stepper, Toggle } from "@explore/kit-core/ui";

  /** The control for one lesson value, as its definition asks: a slider, a choice, a toggle or a stepper. */
  interface Props {
    name: string;
    current: Record<string, number>;
    model: ScopeModel;
    /** A guess the learner hasn't made yet (sliders only): it reads "?" until they do. */
    unplaced: boolean;
    disabled: boolean;
    /** Held this step (its `locked`): shown where it stands, a lock on the setting. */
    held?: boolean;
    onchange: (value: number, settled: boolean) => void;
  }
  let { name, current, model, unplaced, disabled, held = false, onchange }: Props = $props();

  const d = $derived(model.values[name]!);
  const value = $derived(current[name] ?? d.value);
  const label = $derived(d.label ?? name);
  const kind = $derived(d.control ?? "slider");
  /** Room for the widest the value reads, so nothing shifts as it changes. */
  const width = $derived(`${Math.max(formatNumber(d.min, d.format).length, formatNumber(d.max, d.format).length) + 0.5}ch`);
  const discrete = (v: number) => onchange(v, true);
  /**
   * A slider with no step of its own moves freely: a round 1, 2 or 5 just under a hundredth
   * of its range (0.05 for a price from $1 to $9), so it feels continuous and lands on tidy numbers.
   */
  const fine = (span: number) => {
    const unit = 10 ** Math.floor(Math.log10(span / 100));
    return [5, 2, 1].map((m) => m * unit).find((s) => s <= span / 100) ?? unit;
  };
</script>

{#if kind === "slider"}
  <Slider
    {label}
    {value}
    min={d.min}
    max={d.max}
    step={stepOf(d) ?? fine(d.max - d.min)}
    text={formatLive(name, current, model)}
    valueWidth={width}
    placed={!unplaced}
    {disabled}
    {held}
    {onchange}
  />
{:else}
  <div class="row">
    <span class="label text">{label}</span>
    {#if kind === "choice"}
      <div class="grow"><Segmented options={d.choices ?? []} value={value - d.min} {label} {disabled} {held} onchange={(i) => discrete(d.min + i)} /></div>
    {:else if kind === "toggle"}
      <Toggle {label} checked={value >= 0.5} text={choiceName(d, value)} {disabled} {held} onchange={(on) => discrete(on ? 1 : 0)} />
    {:else}
      <Stepper {label} {value} min={d.min} max={d.max} step={stepOf(d)} text={formatLive(name, current, model)} valueWidth={width} {disabled} {held} onchange={discrete} />
    {/if}
  </div>
{/if}

<style>
  .row { display: flex; align-items: center; gap: 12px; min-height: 34px; }
  .label { font-size: 13px; font-weight: 500; color: var(--exa-muted); white-space: nowrap; min-width: var(--label-w, auto); }
  .grow { flex: 1; min-width: 0; max-width: 420px; }
</style>
