/**
 * The camera's physics, in one place: an ideal thin lens focused by moving the
 * whole lens, a round aperture, diffraction, exposure in stops, shot noise and
 * motion during the shutter. Both views read these numbers; neither does its own
 * optics, so the photo and the diagram can't disagree.
 *
 * Units: focal length, sensor sizes, image distances and spots in millimetres;
 * subject and focus distances in metres; shutter in seconds.
 */

export interface CameraSettings {
  /** f-number N. */
  aperture: number;
  /** Seconds. */
  shutter: number;
  iso: number;
  /** Focal length, mm. */
  focal: number;
  /** Focusing distance, m; INFINITY_M or more reads as ∞. */
  focus: number;
  /** Sensor width, mm (3:2). */
  sensor: number;
}

/** Focus at or beyond this many metres is infinity. */
export const INFINITY_M = 1000;
/** Green light, mm: sets the size of the diffraction (Airy) disc. */
export const WAVELENGTH = 0.00055;
/** Full frame's width, for crop factor. */
export const FULL_FRAME = 36;
/** Closest focus, as a multiple of the focal length (0.5 m for a 50 mm lens). */
export const CLOSEST = 10;
/** The sharpness limit is the sensor diagonal ÷ this (a print seen at normal distance). */
export const COC_DIVISOR = 1500;

export interface Lens {
  /** Focal length, mm. */
  f: number;
  N: number;
  /** Focus distance actually used, mm (Infinity at ∞), after clamping to closest focus. */
  s: number;
  /** Lens-to-sensor distance, mm. */
  v: number;
  /** Focus asked for something closer than the lens can focus. */
  clamped: boolean;
  /** Closest focus, m. */
  closest: number;
  /** Sensor width and height, mm. */
  w: number;
  h: number;
  /** Circle-of-confusion limit, mm. */
  coc: number;
  crop: number;
}

export function lens(c: Pick<CameraSettings, "aperture" | "focal" | "focus" | "sensor">): Lens {
  const f = c.focal;
  const closest = (CLOSEST * f) / 1000;
  const asked = c.focus >= INFINITY_M ? Infinity : c.focus * 1000;
  const s = Math.max(asked, CLOSEST * f);
  const v = s === Infinity ? f : (f * s) / (s - f);
  const w = c.sensor;
  const h = (w * 2) / 3;
  return { f, N: c.aperture, s, v, clamped: asked < CLOSEST * f, closest, w, h, coc: Math.hypot(w, h) / COC_DIVISOR, crop: FULL_FRAME / w };
}

/** Image distance for a subject at d metres, mm (negative: a virtual image, the subject is inside f). */
export function imageDistance(L: Lens, d: number): number {
  const u = d * 1000;
  return u === L.f ? Infinity : (L.f * u) / (u - L.f);
}

/** Geometric blur-spot diameter on the sensor for a subject at d metres, mm: c = f²·|d − s| / (N·d·(s − f)). */
export function defocus(L: Lens, d: number): number {
  const u = Math.max(d, 0.001) * 1000;
  if (L.s === Infinity) return (L.f * L.f) / (L.N * u);
  return (L.f * L.f * Math.abs(L.s - u)) / (L.N * u * (L.s - L.f));
}

/** Diffraction: the Airy disc's diameter, mm (2.44·λ·N). */
export const airy = (L: Lens): number => 2.44 * WAVELENGTH * L.N;

/** The whole blur spot: defocus and diffraction added in quadrature, mm. */
export const spot = (L: Lens, d: number): number => Math.hypot(defocus(L, d), airy(L));

/** Sharp enough: the spot is within the circle-of-confusion limit. */
export const isSharp = (L: Lens, d: number): boolean => spot(L, d) <= L.coc * 1.0001;

export interface DepthOfField {
  /** Metres. */
  near: number;
  /** Metres; Infinity when sharp to the horizon. */
  far: number;
  depth: number;
  /** Focus here and everything from half of it to ∞ is sharp, m. */
  hyperfocal: number;
}

/** Where things are sharp enough: the distances at which the spot reaches the limit. */
export function depthOfField(L: Lens): DepthOfField {
  const limit = Math.sqrt(Math.max(0, L.coc ** 2 - airy(L) ** 2));
  const ff = L.f * L.f;
  const k = limit * L.N;
  const hyperfocal = (k > 0 ? ff / k + L.f : Infinity) / 1000;
  if (k <= 0) {
    // Diffraction alone is past the limit: nothing is sharp.
    const at = L.s / 1000;
    return { near: at, far: at, depth: 0, hyperfocal };
  }
  if (L.s === Infinity) return { near: ff / k / 1000, far: Infinity, depth: Infinity, hyperfocal };
  const near = (ff * L.s) / (ff + k * (L.s - L.f)) / 1000;
  const den = ff - k * (L.s - L.f);
  const far = den > 0 ? (ff * L.s) / den / 1000 : Infinity;
  return { near, far, depth: far - near, hyperfocal };
}

/** Horizontal angle of view, degrees, from the sensor's edges through the lens. */
export const angleOfView = (L: Lens): number => (2 * Math.atan(L.w / (2 * L.v)) * 180) / Math.PI;

/** Size on the sensor of 1 mm of subject at d metres (the chief ray through the lens centre). */
export const magnification = (L: Lens, d: number): number => L.v / (Math.max(d, 0.001) * 1000);

/** Stops over (+) or under (−) a correct exposure: E = light + log₂(ISO/100) − log₂(N²/t). */
export const exposure = (c: Pick<CameraSettings, "aperture" | "shutter" | "iso">, light: number): number =>
  light + Math.log2(c.iso / 100) - Math.log2((c.aperture * c.aperture) / c.shutter);

/** Brightness gain for the picture, as encoded values: +1 stop looks like +1 stop. */
export const exposureGain = (E: number): number => 2 ** (Math.max(-14, Math.min(14, E)) / 2.2);

/**
 * Relative grain, %: shot noise from the light collected. At a correct exposure it grows as
 * √(ISO/100) × crop factor; underexposing collects less light still.
 */
export function noise(c: Pick<CameraSettings, "aperture" | "shutter" | "iso" | "sensor">, light: number): number {
  const E = Math.max(-12, Math.min(12, exposure(c, light)));
  return 0.5 * Math.sqrt(c.iso / 100) * (FULL_FRAME / c.sensor) * 2 ** (-E / 2);
}

/** How far a subject moving sideways at `speed` m/s smears across the sensor during the shutter, mm. */
export const smear = (L: Lens, shutter: number, speed: number, d: number): number => Math.abs(speed) * shutter * 1000 * magnification(L, d);
