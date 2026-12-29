import { formatNumber } from "@explore/engine";
import { holds, total, type Frame, type Plan } from "./model.ts";
import type { DistributionState } from "./spec.ts";

/** Amounts in the lesson's format; empty reads "—". */
export const amount = (v: number, s: DistributionState) => formatNumber(v, s.format);
const pct = (f: number) => `${Math.round(f * 100)}%`;

export const splitText = (s: DistributionState, p: Plan) => s.recipients.map((r, i) => `${r.label} ${pct(p.shares[i]!)}`).join(", ");

/** What the learner did, for the AI: "Set the split: Low-income 70%, High-income 30%; 412 received in all after 4 rounds". */
export function splitSummary(s: DistributionState, p: Plan): string {
  const after = p.rounds > 0 ? `; ${amount(p.end, s)} received in all after ${p.rounds} round${p.rounds === 1 ? "" : "s"}` : "";
  return `Set the split: ${splitText(s, p)}${after}`;
}

export function describe(s: DistributionState, p: Plan, fr: Frame): string {
  const held = holds(fr);
  const each = s.recipients.map((r, i) => `${r.label} holds ${amount(held[i]!, s)}`).join(", ");
  const rounds = p.rounds > 0 ? ` Then ${p.rounds} rounds of ${s.via.toLowerCase()}; ${amount(total(fr), s)} received so far.` : "";
  return `${s.label} of ${amount(p.pool, s)} split ${splitText(s, p)}.${rounds} ${each}.`;
}

/** The checkable values. */
export function published(s: DistributionState, p: Plan, fr: Frame): Record<string, number | null> {
  const held = holds(fr);
  const out: Record<string, number | null> = {
    at: fr.at,
    round: Math.max(0, Math.min(p.rounds, Math.floor(fr.at + 1e-9) - 1)),
    left: fr.poolLeft.reduce((a, b) => a + b, 0),
    total: total(fr),
    spent: fr.spent,
    multiplier: p.pool > 0 ? total(fr) / p.pool : null,
    end: p.end,
    limit: p.limit,
  };
  s.recipients.forEach((r, i) => {
    out[`recipients.${r.id}.share`] = p.shares[i]!;
    out[`recipients.${r.id}.holds`] = held[i]!;
    out[`recipients.${r.id}.received`] = fr.received[i]!;
  });
  return out;
}
