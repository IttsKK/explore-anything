import { expect, it } from "vitest";
import { plain } from "../src/shared/jsx/plain.ts";

it("keeps labels as words, with only raised and lowered text", () => {
  expect(plain("<img src=x onerror=run()>")).toBe("&lt;img src=x onerror=run()&gt;");
  expect(plain("a < b & c")).toBe("a &lt; b &amp; c");
  expect(plain("x<sup>2</sup> + y<sub>1</sub>")).toBe("x<sup>2</sup> + y<sub>1</sub>");
  expect(plain("<sub onclick=run()>1</sub>")).toBe("&lt;sub onclick=run()&gt;1</sub>");
});
