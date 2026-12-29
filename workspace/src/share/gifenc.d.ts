/** gifenc ships no types: what we use of it. */
declare module "gifenc" {
  type Palette = number[][];
  type Pixels = Uint8Array | Uint8ClampedArray;
  export function quantize(rgba: Pixels, colours: number, options?: { format?: "rgb565" | "rgb444" | "rgba4444" }): Palette;
  export function GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, options?: { palette?: Palette; delay?: number; repeat?: number; transparent?: boolean; transparentIndex?: number; dispose?: number }): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
  };
}
