/** What can stand in front of the camera, at its real size, so perspective is honest. */

export const KINDS = ["person", "cyclist", "tree", "lamp", "flower", "bird", "car", "house"] as const;
export type Kind = (typeof KINDS)[number];

export interface KindSize {
  /** Height and width in metres. */
  h: number;
  w: number;
  /** Height of its lowest point above the ground, m (a flying bird). */
  lift: number;
  /** A point light, as a height above the ground in m: it becomes a disc of bokeh when out of focus. */
  light?: number;
}

export const SIZES: Record<Kind, KindSize> = {
  person: { h: 1.72, w: 0.58, lift: 0 },
  cyclist: { h: 1.76, w: 1.82, lift: 0 },
  tree: { h: 6, w: 4.7, lift: 0 },
  lamp: { h: 3.6, w: 0.5, lift: 0, light: 3.32 },
  flower: { h: 0.42, w: 0.26, lift: 0 },
  bird: { h: 0.2, w: 0.36, lift: 2.6 },
  car: { h: 1.5, w: 4.3, lift: 0 },
  house: { h: 7.5, w: 9, lift: 0 },
};

/** "person" → "Person", for summaries and default labels. */
export const kindName = (k: Kind): string => k[0]!.toUpperCase() + k.slice(1);
