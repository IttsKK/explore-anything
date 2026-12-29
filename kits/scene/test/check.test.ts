import { expect, it } from "vitest";
import { missingButtons, peeks } from "../src/live/check.ts";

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
