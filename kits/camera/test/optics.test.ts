import { describe, expect, it } from "vitest";
import { airy, angleOfView, defocus, depthOfField, exposure, imageDistance, isSharp, lens, magnification, noise, smear, spot } from "../src/shared/optics.ts";
import { apertureText, distanceText, isoText, shutterText, spotText, stopsText } from "../src/shared/stops.ts";

const ff = (aperture: number, focal: number, focus: number, sensor = 36) => lens({ aperture, focal, focus, sensor });

describe("thin lens", () => {
  it("moves the lens out to focus closer", () => {
    expect(ff(2, 50, 3).v).toBeCloseTo(50.847, 2);
    expect(ff(2, 50, 1000).v).toBe(50);
    expect(ff(2, 50, 0.5).v).toBeCloseTo(55.556, 2);
  });

  it("clamps focus to the closest focus, 10 × f, and never returns a negative or infinite v", () => {
    for (const focus of [0, 0.01, 0.05, 0.2, 0.49]) {
      const L = ff(2, 50, focus);
      expect(L.clamped).toBe(true);
      expect(L.s).toBe(500);
      expect(Number.isFinite(L.v) && L.v > 0).toBe(true);
    }
    expect(ff(2, 24, 0.1).closest).toBeCloseTo(0.24);
    expect(ff(2, 50, 0.5).clamped).toBe(false);
  });

  it("reads 1000 m or more as infinity", () => {
    expect(ff(2, 50, 1000).s).toBe(Infinity);
    expect(ff(2, 50, 999).s).toBe(999000);
  });

  it("has a 50 mm full-frame lens see about 40° and a 100 mm about 20°", () => {
    expect(angleOfView(ff(4, 50, 1000))).toBeCloseTo(39.6, 1);
    expect(angleOfView(ff(4, 100, 1000))).toBeCloseTo(20.4, 1);
    expect(angleOfView(ff(4, 8, 1000))).toBeGreaterThan(130);
  });

  it("forms a virtual image for a subject inside f, with a blur that stays finite and continuous", () => {
    const L = ff(2, 50, 3);
    expect(imageDistance(L, 0.04)).toBeLessThan(0);
    const at = (d: number) => defocus(L, d);
    expect(at(0.05)).toBeCloseTo(25, 5); // the aperture's own diameter, f/N
    expect(Math.abs(at(0.0499) - at(0.0501))).toBeLessThan(0.2);
    expect(Number.isFinite(at(0.05))).toBe(true);
  });
});

describe("depth of field, against published tables (CoC = diagonal / 1500)", () => {
  it("50 mm f/2 at 3 m on full frame: about 2.8 to 3.2 m", () => {
    const d = depthOfField(ff(2, 50, 3));
    expect(d.near).toBeCloseTo(2.81, 1);
    expect(d.far).toBeCloseTo(3.22, 1);
  });

  it("85 mm f/1.4 at 2 m: a few centimetres either side", () => {
    const d = depthOfField(ff(1.4, 85, 2));
    expect(d.near).toBeCloseTo(1.98, 2);
    expect(d.far).toBeCloseTo(2.02, 2);
  });

  it("50 mm f/8 at 3 m: about 2.4 to 4 m (diffraction trims it slightly)", () => {
    const d = depthOfField(ff(8, 50, 3));
    expect(d.near).toBeGreaterThan(2.35);
    expect(d.near).toBeLessThan(2.45);
    expect(d.far).toBeGreaterThan(3.9);
    expect(d.far).toBeLessThan(4.15);
  });

  it("is shallower up close and on a longer lens, deeper stopped down and on a smaller sensor", () => {
    const depth = (N: number, f: number, s: number, sensor = 36) => depthOfField(ff(N, f, s, sensor)).depth;
    expect(depth(2.8, 50, 1)).toBeLessThan(depth(2.8, 50, 3));
    expect(depth(2.8, 100, 3)).toBeLessThan(depth(2.8, 50, 3));
    expect(depth(8, 50, 3)).toBeGreaterThan(depth(2.8, 50, 3));
    // Same framing on a phone: a 7 mm lens on a 9.8 mm sensor at f/1.8 focused at 4 m is sharp to the horizon.
    expect(depthOfField(ff(1.8, 7, 4, 9.8)).far).toBe(Infinity);
    expect(depthOfField(ff(1.8, 26, 4)).far).toBeLessThan(8);
  });

  it("puts the blur spot exactly at the limit at the near and far edges", () => {
    const L = ff(2.8, 50, 4);
    const d = depthOfField(L);
    expect(spot(L, d.near)).toBeCloseTo(L.coc, 6);
    expect(spot(L, d.far)).toBeCloseTo(L.coc, 6);
    expect(isSharp(L, 4)).toBe(true);
    expect(isSharp(L, d.far * 1.05)).toBe(false);
  });

  it("runs to infinity from half the hyperfocal distance", () => {
    const L0 = ff(8, 24, 1000);
    const H = depthOfField(L0).hyperfocal;
    const d = depthOfField(ff(8, 24, H));
    expect(d.far).toBe(Infinity);
    expect(d.near).toBeCloseTo(H / 2, 1);
    expect(depthOfField(L0).far).toBe(Infinity);
  });

  it("makes f/22 soft through diffraction, and on full frame at f/32 nothing is sharp", () => {
    expect(airy(ff(22, 50, 3))).toBeCloseTo(0.0295, 3);
    const d = depthOfField(ff(32, 50, 3));
    expect(d.depth).toBe(0);
    expect(isSharp(ff(32, 50, 3), 3)).toBe(false);
  });
});

describe("exposure, grain and motion", () => {
  it("follows the sunny-16 rule", () => {
    expect(exposure({ aperture: 16, shutter: 1 / 125, iso: 100 }, 15)).toBeCloseTo(0, 1);
    expect(exposure({ aperture: 16, shutter: 1 / 125, iso: 200 }, 15)).toBeCloseTo(1, 1);
  });

  it("counts 1/60 to 1/500 as three stops darker", () => {
    const at = (shutter: number) => exposure({ aperture: 4, shutter, iso: 100 }, 12);
    expect(at(1 / 60) - at(1 / 500)).toBeCloseTo(3.06, 1);
  });

  it("grows grain with ISO, crop and underexposure", () => {
    const base = { aperture: 4, shutter: 1 / 125, sensor: 36 };
    const light = Math.log2(16 ** 2 * 125); // correct at f/16, 1/125, ISO 100
    expect(noise({ ...base, aperture: 16, iso: 100 }, light)).toBeCloseTo(0.5, 2);
    expect(noise({ ...base, aperture: 16, iso: 400 }, light - 2)).toBeCloseTo(1, 2);
    expect(noise({ ...base, aperture: 16, iso: 100, sensor: 18 }, light)).toBeCloseTo(1, 2);
    expect(noise({ ...base, aperture: 16, iso: 100 }, light - 2)).toBeCloseTo(1, 2);
  });

  it("smears a moving subject by speed × time × magnification", () => {
    const L = ff(4, 50, 8);
    expect(magnification(L, 8)).toBeCloseTo(0.00632, 4);
    expect(smear(L, 1 / 60, 6, 8)).toBeCloseTo(0.632, 2);
    expect(smear(L, 1 / 1000, 6, 8)).toBeLessThan(L.coc * 1.5);
  });
});

describe("words", () => {
  it("prints settings the way a camera does", () => {
    expect(apertureText(1.4 * 2 ** 1.5)).toBe("f/4");
    expect(apertureText(1.4 * 2 ** 0.5)).toBe("f/2");
    expect(apertureText(2.83)).toBe("f/2.8");
    expect(shutterText(1 / 250)).toBe("1/250");
    expect(shutterText(2 ** -8)).toBe("1/250");
    expect(shutterText(0.5)).toBe("0.5″");
    expect(shutterText(30)).toBe("30″");
    expect(isoText(100 * 2 ** 2)).toBe("ISO 400");
    expect(distanceText(0.4)).toBe("40 cm");
    expect(distanceText(2.46)).toBe("2.5 m");
    expect(distanceText(2000)).toBe("∞");
    expect(spotText(0.018)).toBe("18 µm");
    expect(spotText(0.4213)).toBe("0.42 mm");
    expect(stopsText(1.34)).toBe("+1.3");
    expect(stopsText(-0.66)).toBe("−0.7");
    expect(stopsText(0.02)).toBe("0");
  });

  it("reads an empty setting as —, never a made-up stop", () => {
    for (const text of [apertureText, shutterText, isoText, distanceText, spotText, stopsText]) expect(text(Number.NaN)).toBe("—");
    expect(distanceText(Infinity)).toBe("∞");
  });
});
