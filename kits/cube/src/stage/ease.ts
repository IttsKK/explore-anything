/** Settles with a touch of give, like a real cube clicking home. */
export const click = (t: number) => { const c = 0.9; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
export const smooth = (t: number) => t * t * (3 - 2 * t);
