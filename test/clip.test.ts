import { expect, it } from "vitest";
import { wrap } from "../workspace/src/share/compose.ts";
import { coloursIn } from "../workspace/src/share/encode.ts";

it("fits a question on a clip in two lines, cut short past that", () => {
  const measure = (t: string) => t.length;
  expect(wrap("Why do cats land on their feet?", measure, 40, 2)).toEqual(["Why do cats land on their feet?"]);
  expect(wrap("Why do cats land on their feet?", measure, 16, 2)).toEqual(["Why do cats land", "on their feet?"]);
  const long = wrap("How does a very long question with far too many words in it end up", measure, 20, 2);
  expect(long).toHaveLength(2);
  expect(long[1]).toMatch(/…$/);
  for (const line of [...long, ...wrap("Donaudampfschifffahrtsgesellschaft", measure, 10, 2)]) expect(line.length).toBeLessThanOrEqual(20);
  expect(wrap("", measure, 20, 2)).toEqual([]);
});

it("keeps a window's flat colours exact in a GIF", () => {
  const px = new Uint8ClampedArray(4 * 10_000);
  for (let i = 0; i < 10_000; i++) px.set(i < 6000 ? [244, 245, 247, 255] : i < 9000 ? [255, 255, 255, 255] : [i % 256, 90, 40, 255], i * 4);
  const { palette, flat } = coloursIn(px, () => [[240, 240, 248], [10, 90, 40]]);
  expect(palette).toContainEqual([244, 245, 247]);
  expect(palette).toContainEqual([255, 255, 255]);
  expect(palette).not.toContainEqual([240, 240, 248]);
  expect(palette).toContainEqual([10, 90, 40]);
  expect(palette.slice(0, flat)).toContainEqual([244, 245, 247]);
});
