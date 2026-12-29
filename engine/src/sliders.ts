import type { Change } from "@explore/protocol";

/** Positions at or under which a slider visibly jumps between them. */
const FEW = 16;
/** Labels and formats that read as an amount, which slides rather than counts. */
const AMOUNT_LABEL = /\b(price|wage|salary|income|rent|speed|velocity|distance|length|height|width|depth|temperature|weight|mass|rate)\b/i;
const AMOUNT_FORMAT = /[$£€¥%°]|\d\s*(m|cm|mm|km|s|ms|kg|g|N|J|W|V|A|Ω|Hz|mph|km\/h|m\/s)\b/;

/**
 * Amounts (a price, a speed) given a coarse step: the slider jumps between a
 * few positions instead of sliding. Whole steps are for things counted whole
 * (people, cups); an amount slides freely and its format rounds what's shown.
 */
export function coarseAmounts(changes: readonly Change[]): string[] {
  const out: string[] = [];
  for (const change of changes) {
    if (change.do !== "define") continue;
    for (const [name, def] of Object.entries(change.values ?? {})) {
      if (def.step === undefined || def.play || (def.control && def.control !== "slider")) continue;
      const positions = Math.round((def.max - def.min) / def.step);
      const amount = AMOUNT_LABEL.test(def.label ?? name) || (def.format !== undefined && AMOUNT_FORMAT.test(def.format));
      if (!amount || positions > FEW) continue;
      out.push(
        `${name}${def.label ? ` ("${def.label}")` : ""} moves in steps of ${def.step}, so its slider jumps between ${positions + 1} positions instead of sliding. It's an amount: leave step out so it slides smoothly, and give it a format that rounds what's shown ("$0.00", "0.0 m/s"). Keep step for things counted whole (people, cups).`,
      );
    }
  }
  return out;
}
