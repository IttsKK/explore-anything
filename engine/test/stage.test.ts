import type { Change } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { applyChanges, emptyStage, modelOf, propagate, resolveItems, validateBinding, writesFrom } from "../src/index.ts";
import { registry } from "./fixture.ts";
import { issues } from "./helpers.ts";

const apply = (changes: Change[], stage = emptyStage()) => applyChanges(stage, changes, registry).stage;
const define: Change = { do: "define", values: { p: { value: 2, min: 0, max: 10 } }, formulas: { double: "2*p" } };
const dial = (id: string, state: Record<string, unknown>) => ({ do: "add", items: [{ id, kind: "test.dial", state, display: {} }] }) as Change;

describe("changes", () => {
  it("adds with defaults, generated ids and placement", () => {
    const stage = apply([{ do: "add", items: [{ kind: "test.dial", state: { value: 1 }, display: {} }] }]);
    expect(stage.items[0]).toMatchObject({ id: "dial1", region: { col: 1, row: 1, cols: 2, rows: 2 }, display: { ticks: true } });
  });

  it("gives a new item the room of one the same step removes, in either order", () => {
    const start = apply([dial("a", { value: 1 })]);
    const [add, remove] = [dial("b", { value: 2 }), { do: "remove", ids: ["a"] } as Change];
    expect(apply([add, remove], start).items[0]!.region).toEqual(apply([remove, add], start).items[0]!.region);
  });

  it("is all or nothing, and says which change failed and why", () => {
    const start = apply([dial("a", { value: 1 })]);
    expect(issues(() => apply([{ do: "update", patches: [{ id: "a", state: { value: 5 } }] }, { do: "remove", ids: ["zzz"] }], start))).toMatch(/Change 2 \(remove\)/);
    expect(start.items[0]!.state.value).toBe(1);
    expect(issues(() => apply([dial("b", { value: "big" })]))).toMatch(/items\[0\]\.state\.value/);
  });

  it("merges updates and re-validates", () => {
    const stage = apply([dial("a", { value: 1 }), { do: "update", patches: [{ id: "a", state: { label: "x" } }] }]);
    expect(stage.items[0]!.state).toMatchObject({ value: 1, label: "x" });
    expect(issues(() => apply([{ do: "update", patches: [{ id: "nope", state: {} }] }], stage))).toMatch(/No component/);
  });

  it("sets values only within their ranges, and only values", () => {
    expect(apply([define, { do: "set", values: { p: 4 } }]).values.p!.value).toBe(4);
    expect(issues(() => apply([define, { do: "set", values: { p: 40 } }]))).toMatch(/outside its range/);
    expect(issues(() => apply([define, { do: "set", values: { double: 4 } }]))).toMatch(/formulas can't be set/);
  });
});

describe("live fields", () => {
  it("follow formulas, through later sets too", () => {
    const stage = apply([define, dial("a", { value: { "=": "double" }, marks: [{ x: { "=": "p + 1" } }] }), { do: "set", values: { p: 3 } }]);
    expect(stage.items[0]!.state).toMatchObject({ value: 6, marks: [{ x: 4 }] });
    expect(stage.items[0]!.live).toEqual({ value: "double", "marks.0.x": "p + 1" });
  });

  it("need the names they use defined first", () => {
    expect(issues(() => apply([dial("a", { value: { "=": "double" } })]))).toMatch(/"double" isn't defined/);
  });

  it("refuse values the component can't take", () => {
    expect(issues(() => apply([{ do: "define", values: { p: { value: 1, min: 0, max: 500 } } }, dial("a", { value: { "=": "p" } }), { do: "set", values: { p: 300 } }]))).toMatch(/can't be drawn/);
  });

  it("are dropped when an update replaces their field", () => {
    const stage = apply([define, dial("a", { value: { "=": "p" } }), { do: "update", patches: [{ id: "a", state: { value: 7 } }] }]);
    expect(stage.items[0]!.live).toBeUndefined();
  });

  it("re-resolve for new values, skipping what a component would reject", () => {
    const stage = apply([{ do: "define", values: { p: { value: 1, min: 0, max: 500 } } }, dial("a", { value: { "=": "p" } })]);
    const model = modelOf(stage);
    expect(resolveItems(stage.items, model.evaluate({ p: 9 }), model, registry)[0]!.state.value).toBe(9);
    expect(resolveItems(stage.items, model.evaluate({ p: 300 }), model, registry)).toBe(stage.items);
  });

  it("set the value back when the learner drags a field written as a bare value", () => {
    const stage = apply([define, dial("a", { value: { "=": "p" }, marks: [{ x: { "=": "double" } }] })]);
    const item = stage.items[0]!;
    const after = { ...item.state, value: 7, marks: [{ x: 1 }] };
    expect(writesFrom(item, item.state, after, modelOf(stage))).toEqual({ p: 7 });
  });
});

describe("bindings", () => {
  const two = () => apply([define, dial("a", { value: 1 }), dial("b", { value: 0 })]);

  it("validate inputs, types, maps and loops", () => {
    const bind = (binding: object, stage = two()) => apply([{ do: "bind", binding } as Change], stage);
    expect(issues(() => bind({ from: { component: "a", property: "value" }, to: { component: "b", input: "nope" } }))).toMatch(/no input "nope"/);
    expect(issues(() => bind({ from: { component: "a", property: "value" }, to: { component: "b", input: "label" } }))).toMatch(/Types differ/);
    expect(issues(() => bind({ from: { component: "a", property: "value" }, to: { component: "b", input: "value" }, map: "import(v)" }))).toMatch(/map:/);
    expect(issues(() => bind({ from: { component: "a", property: "value" }, to: { value: "double" } }))).toMatch(/formulas can't be bound/);
    const linked = bind({ from: { component: "a", property: "value" }, to: { component: "b", input: "value" }, map: "v*2" });
    expect(validateBinding(linked, { from: { component: "b", property: "value" }, to: { component: "a", input: "value" } }, registry).join(" ")).toMatch(/loop/);
  });

  it("carry values to components and to lesson values", () => {
    const stage = apply(
      [
        { do: "bind", binding: { from: { component: "a", property: "value" }, to: { component: "b", input: "value" }, map: "v*2" } },
        { do: "bind", binding: { from: { component: "a", property: "value" }, to: { value: "p" } } },
      ],
      two(),
    );
    const out = propagate(stage, "a", { value: 3 }, registry);
    expect(out.stage.items.find((i) => i.id === "b")!.state.value).toBe(6);
    expect(out.values).toEqual({ p: 3 });
    expect(propagate(out.stage, "a", { value: 3 }, registry).stage).toBe(out.stage);
  });

  it("leave a lesson value empty when its property is cleared, not before it's published", () => {
    const stage = apply([{ do: "bind", binding: { from: { component: "a", property: "value" }, to: { value: "p" } } }], two());
    expect(propagate(stage, "a", {}, registry).emptied).toEqual([]);
    const out = propagate(stage, "a", {}, registry, ["value"]);
    expect(out.emptied).toEqual(["p"]);
    expect(out.values).toEqual({});
  });
});
