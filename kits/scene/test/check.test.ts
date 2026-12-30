import { expect, it } from "vitest";
import { missingButtons, oneMany, peeks, sumOff } from "../src/live/check.ts";

it("notices a button the text names that isn't there", () => {
  const buttons = { shown: ["Start a rumor"], hidden: ["Run 20 at once"] };
  expect(missingButtons("Press **Start a rumor**, then **Run 20 at once**.", buttons)).toHaveLength(1);
  expect(missingButtons("Press **Launch**.", buttons)[0]).toContain('"Launch"');
  expect(missingButtons("The rumor gets **one chance**. Press **start a rumor** or **Play**.", buttons)).toEqual([]);
});

it("won't let a button give a prediction away", () => {
  const buttons = { shown: ["Cut it"], hidden: [] };
  const reveal = [{ when: "at the reveal", values: { off: 1 } }];
  const ask = (type: string, prompt = "What will happen?") => ({ type, prompt, options: 3 });
  expect(peeks(ask("choice"), [], buttons)[0]).toMatch(/before choosing/);
  expect(peeks(ask("choice", "Why did it stop?"), [], buttons)).toEqual([]);
  expect(peeks(ask("predict"), [], buttons)[0]).toMatch(/Nothing happens/);
  expect(peeks(ask("predict"), reveal, buttons, "exa.circle()")[0]).toMatch(/Tapping an answer/);
  expect(peeks(ask("predict"), reveal, buttons, "exa.guess(n => n)")).toEqual([]);
});

it("notices a sum whose rounded parts don't add up", () => {
  expect(sumOff("$1,610 payment − $1,232 interest = $379")).toBe("$1,610 payment − $1,232 interest = $379");
  expect(sumOff("0.3 + 0.3 = 0.7")).toBeTruthy();
  expect(sumOff("$905 + $992 = $1,896")).toBeTruthy();
  for (const fine of ["$1,610 − $1,232 = $378", "2 + 3 + 4 = 9", "5 kg + 300 g = 5.3 kg", "1 h + 30 min = 90 min", "3 × 4 = 12", "10 + 11 ≈ 22", "x = 5", "1/3 + 1/3 = 0.7", "5 - 8 = -3", "Speed = 5 m/s", "1 + 1 = 10 in binary"]) expect(sumOff(fine)).toBeUndefined();
});

it("notices a plural after one", () => {
  expect(oneMany("It pushes across at 1 knots")).toBe("1 knots");
  for (const fine of ["11 knots", "0.1 knots", "1 bus", "1 plus 2", "step 1 has begun", "1 knot", "2-1 goals"]) expect(oneMany(fine)).toBeUndefined();
});
