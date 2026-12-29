/** `{id}` in a label or note: a group's live count, or how many of a link set's links are drawn. */
const PLACEHOLDER = /\{\s*([A-Za-z]\w*)\s*\}/g;

/** The ids a text quotes, e.g. "{kids} children" → ["kids"]. */
export const quoted = (text: string): string[] => [...text.matchAll(PLACEHOLDER)].map((m) => m[1]!);

/** The text with each `{id}` written as its number now; unknown ids are left as written. */
export function fillIn(text: string, counts: Record<string, number>): string {
  return text.replace(PLACEHOLDER, (whole, id: string) => (id in counts ? String(counts[id]) : whole));
}

/** Item names: 1, 2, 3… or A, B, C… (then AA, AB… past Z, which a 60-item cap rarely reaches). */
export function itemName(kind: "numbers" | "letters", index: number): string {
  if (kind === "numbers") return String(index + 1);
  let n = index;
  let name = "";
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}
