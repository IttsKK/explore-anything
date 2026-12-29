/**
 * Camera settings as a camera prints them: rounded to the nearest marked third
 * of a stop (f/2.8, 1/250, ISO 400), never "f/2.83".
 */

/** Marked f-numbers, a third of a stop apart. */
const APERTURES = [0.95, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 25, 29, 32];

/** Marked shutter speeds in seconds, longest first. */
const SHUTTERS = [
  30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3.2, 2.5, 2, 1.6, 1.3, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 13, 1 / 15, 1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50,
  1 / 60, 1 / 80, 1 / 100, 1 / 125, 1 / 160, 1 / 200, 1 / 250, 1 / 320, 1 / 400, 1 / 500, 1 / 640, 1 / 800, 1 / 1000, 1 / 1250, 1 / 1600, 1 / 2000, 1 / 2500, 1 / 3200, 1 / 4000,
  1 / 5000, 1 / 6400, 1 / 8000,
];

const ISOS = [
  50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600, 32000, 40000,
  51200, 64000, 80000, 102400, 128000, 160000, 204800, 256000, 320000, 409600,
];

/** The marked value nearest to `x`, measured in stops (by ratio, not difference). */
export function nearestMarked(x: number, marks: readonly number[]): number {
  let best = marks[0]!;
  for (const m of marks) if (Math.abs(Math.log(m / x)) < Math.abs(Math.log(best / x))) best = m;
  return best;
}

/** A setting that has no value right now (an empty readout) reads "—", never a made-up stop. */
const EMPTY = "—";
const none = (x: number) => !Number.isFinite(x) || x <= 0;

export const apertureText = (N: number): string => (none(N) ? EMPTY : `f/${nearestMarked(N, APERTURES)}`);

export function shutterText(t: number): string {
  if (none(t)) return EMPTY;
  const m = nearestMarked(t, SHUTTERS);
  if (m >= 0.3) return `${Number(m.toFixed(1))}″`;
  return `1/${Math.round(1 / m)}`;
}

export const isoText = (iso: number): string => (none(iso) ? EMPTY : `ISO ${nearestMarked(iso, ISOS)}`);

/** A distance for people: "40 cm", "2.5 m", "15 m", "∞". */
export function distanceText(m: number): string {
  if (Number.isNaN(m)) return EMPTY;
  if (!Number.isFinite(m) || m >= 1000) return "∞";
  if (m < 1) return `${Math.round(m * 100)} cm`;
  if (m < 10) return `${Number(m.toFixed(1))} m`;
  return `${Math.round(m)} m`;
}

/** A small length on the sensor: "0.42 mm", "18 µm". */
export function spotText(mm: number): string {
  if (!Number.isFinite(mm)) return EMPTY;
  if (mm < 0.1) return `${Math.round(mm * 1000)} µm`;
  if (mm < 10) return `${Number(mm.toFixed(2))} mm`;
  return `${Math.round(mm)} mm`;
}

/** Stops as a camera's meter shows them: "+1.3", "−0.7", "0". */
export function stopsText(E: number): string {
  if (!Number.isFinite(E)) return EMPTY;
  const r = Math.round(E * 3) / 3;
  if (Math.abs(r) < 0.05) return "0";
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}`;
}
