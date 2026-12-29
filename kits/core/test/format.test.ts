import { describe, expect, it } from "vitest";
import { fmt, short } from "../src/format.ts";

describe("number formatting", () => {
  it("uses a true minus and fixed digits", () => {
    expect(fmt(-1.5)).toBe("−1.50");
    expect(fmt(-0.0001)).toBe("0.00");
  });

  it("drops trailing decimal zeros but never integer zeros", () => {
    expect(short(2.5)).toBe("2.5");
    expect(short(3)).toBe("3");
    expect(short(500, 0)).toBe("500");
    expect(short(100)).toBe("100");
    expect(short(10.4, 0)).toBe("10");
    expect(short(-20)).toBe("−20");
  });
});
