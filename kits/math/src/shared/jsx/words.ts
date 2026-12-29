/**
 * Whether a label is maths (a symbol, a short name, an equation), drawn in the
 * italic maths face, or words ("Price point", "Demand"), drawn in the UI face.
 * One rule for every label, so a name reads the same wherever it's drawn.
 */
export const isMath = (text: string): boolean => /[=<>^²³√·≤≥θπ]/.test(text) || text.trim().length <= 2;
