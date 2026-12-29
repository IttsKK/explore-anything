import { ValueDef } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { formatLive, sampleScopes, ScopeModel } from "../src/index.ts";

const problems = (def: unknown) => {
  const r = ValueDef.safeParse(def);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("lesson value controls", () => {
  it("checks each control's shape, saying what to fix", () => {
    expect(problems({ value: 0, min: 0, max: 2, control: "choice", choices: ["Walk", "Bike", "Car"] })).toEqual([]);
    expect(problems({ value: 0, min: 0, max: 2, control: "choice" })).toEqual([expect.stringMatching(/needs choices/)]);
    expect(problems({ value: 0, min: 0, max: 2, control: "choice", choices: ["A", "B"] })).toEqual([expect.stringMatching(/3 names for 0…2/)]);
    expect(problems({ value: 0, min: 0, max: 2, control: "toggle" })).toEqual([expect.stringMatching(/min 0 and max 1/)]);
    expect(problems({ value: 1.5, min: 0, max: 3, control: "stepper" })).toEqual([expect.stringMatching(/whole numbers/)]);
    expect(problems({ value: 0, min: 0, max: 1, choices: ["Off", "On"] })).toEqual([expect.stringMatching(/go with control/)]);
  });

  it("quotes a choice by its name", () => {
    const model = new ScopeModel({ mode: { value: 1, min: 0, max: 2, control: "choice", choices: ["Walk", "Bike", "Car"] } }, {});
    expect(formatLive("mode", { mode: 2 }, model)).toBe("Car");
    expect(formatLive("mode + 1", { mode: 2 }, model)).toBe("3");
  });

  it("samples whole-number controls at every setting, so exact goals are reachable", () => {
    const model = new ScopeModel({ n: { value: 2, min: 2, max: 9, control: "stepper" }, on: { value: 0, min: 0, max: 1, control: "toggle" } }, {});
    const scopes = sampleScopes(model, ["n", "on"]);
    expect(scopes).toHaveLength(16);
    expect(scopes.some((s) => s.n === 6 && s.on === 1)).toBe(true);
  });
});
