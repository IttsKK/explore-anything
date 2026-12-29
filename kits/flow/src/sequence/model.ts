import { formatNumber } from "@explore/engine";
import { elapsedAt, timing, type Timing } from "./layout.ts";
import type { SequenceState } from "./spec.ts";

export interface SequenceModel {
  timing: Timing;
  /** The playhead, held to the exchange. */
  at: number;
  delivered: number;
  elapsed: number;
  values: Record<string, number>;
}

export function sequenceModel(s: SequenceState): SequenceModel {
  const t = timing(s.messages.map((m) => m.takes));
  const n = s.messages.length;
  const at = Math.max(0, Math.min(n, s.at));
  const delivered = Math.min(n, Math.floor(at + 1e-9));
  const elapsed = elapsedAt(at, t);
  return { timing: t, at, delivered, elapsed, values: { at, delivered, elapsed, total: t.total } };
}

/** "240 ms": whole units once times are large, a decimal while they're small. */
export function timeText(v: number, s: SequenceState, total: number): string {
  return `${formatNumber(v, total >= 20 ? "0" : "0.0")}${s.unit ? ` ${s.unit}` : ""}`;
}

const nameOf = (s: SequenceState, id: string) => s.actors.find((a) => a.id === id)?.label ?? id;

export function moveSummary(s: SequenceState, m: SequenceModel): string {
  const n = s.messages.length;
  const time = timeText(m.elapsed, s, m.timing.total);
  if (m.at >= n) return `Moved to the end: all ${n} messages delivered, ${time}`;
  const i = Math.min(n - 1, Math.floor(m.at + 1e-9));
  return `Moved to message ${i + 1} of ${n} (${s.messages[i]!.label}), ${time}`;
}

export function describeSequence(s: SequenceState, m: SequenceModel): string {
  const steps = s.messages.map((x) => (x.from === x.to ? `${nameOf(s, x.from)} ${x.label}` : `${nameOf(s, x.from)} sends ${x.label} to ${nameOf(s, x.to)}`));
  return `Sequence of ${s.messages.length} messages: ${steps.join("; ")}. ${m.delivered} delivered, ${timeText(m.elapsed, s, m.timing.total)} of ${timeText(m.timing.total, s, m.timing.total)}.`;
}
