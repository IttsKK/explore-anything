import { describe, expect, it } from "vitest";
import { HIT_PX, hitRadius } from "../src/hit.ts";

describe("hitRadius", () => {
  it("keeps a hit circle that is already big enough on screen", () => {
    expect(hitRadius(18, 1)).toBe(18);
  });

  it("grows one drawn small so it takes presses over the minimum across", () => {
    // A drawing shown at half size: an 18-unit radius is 18 px across, under 24.
    expect(hitRadius(9, 1, HIT_PX)).toBe(12);
    expect(hitRadius(18, 0.5, 44)).toBe(44);
  });

  it("leaves the radius alone when the scale isn't known yet", () => {
    expect(hitRadius(10, 0)).toBe(10);
    expect(hitRadius(10, Number.NaN)).toBe(10);
  });
});
