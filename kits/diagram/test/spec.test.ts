import { matchProperty } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import diagram, { scene } from "../src/manifest.ts";
import { describe as describeScene, sceneModel } from "../src/scene/model.ts";
import { fillIn, itemName, quoted } from "../src/scene/words.ts";

const people = { id: "people", count: 5, layout: "circle", shape: "person", itemLabels: "letters" };
const errors = (state: unknown) => {
  const r = scene.state.safeParse(state);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("diagram scene spec", () => {
  it("accepts the example and fills in defaults", () => {
    const s = scene.state.parse(scene.example);
    expect(s.links[0]).toMatchObject({ style: "line", tone: "muted" });
    expect(s.notes).toEqual([]);
    expect(scene.display.parse({})).toEqual({ labels: true });
    expect(diagram.id).toBe("diagram");
  });

  it("says plainly what's wrong with links", () => {
    expect(errors({ groups: [people], links: [{ id: "h", in: "folk" }] })).toEqual(['No group "folk"; groups are "people"']);
    expect(errors({ groups: [people], links: [{ id: "h", in: "people", to: "people" }] })[0]).toMatch(/another group/);
    expect(errors({ groups: [people], links: [{ id: "h", in: "people", pattern: "list" }] })[0]).toMatch(/needs pairs/);
    expect(errors({ groups: [people], links: [{ id: "h", in: "people", pattern: "list", pairs: [[2, 2]] }] })[0]).toMatch(/itself/);
    expect(errors({ groups: [people], links: [{ id: "h", in: "people", pairs: [[1, 2]] }] })[0]).toMatch(/goes with pattern 'list'/);
    expect(errors({ groups: [people], links: [{ id: "h", in: "people", pattern: "one-to-one" }] })[0]).toMatch(/give 'to'/);
    expect(errors({ groups: [people, { id: "b", count: 2 }], links: [{ id: "h", in: "people", to: "b", pattern: "ring" }] })[0]).toMatch(/within one group/);
    expect(errors({ groups: [people], links: [{ id: "h", in: "people", pattern: "list", pairs: [[1, 61]] }] })).not.toEqual([]);
  });

  it("checks ids, counts and the {id}s quoted in text", () => {
    expect(errors({ groups: [people, { ...people }] })[0]).toMatch(/Duplicate id "people"/);
    expect(errors({ groups: [{ id: "a", count: 61 }] })).not.toEqual([]);
    expect(errors({ groups: [{ id: "a", count: 3, label: "{b} things" }] })[0]).toMatch(/\{b\} isn't a group or link set/);
    expect(errors({ groups: [{ id: "a", count: 3 }], notes: [{ text: "hi", group: "z" }] })[0]).toMatch(/No group "z"/);
    expect(errors({ groups: [] })).not.toEqual([]);
  });

  it("publishes counts and links drawn, and lights the newest link mid-reveal", () => {
    const state = scene.state.parse({ groups: [{ ...people, count: 4.6, filled: 2 }], links: [{ id: "h", in: "people", shown: 3 }] });
    const m = sceneModel(state, { labels: true });
    // All-pairs within a group can be tapped, so it also says which item is isolated (none).
    expect(m.values).toEqual({ "groups.people.count": 5, "groups.people.filled": 2, "links.h.shown": 3, "links.h.total": 10, "links.h.focus": 0, "links.h.focused": 0 });
    expect(m.items.filter((i) => i.solid)).toHaveLength(2);
    expect(m.links.map((l) => l.newest)).toEqual([false, false, true]);
    expect([...m.hot]).toEqual(["people:0", "people:3"]);
    expect(describeScene(state, m)).toBe("5 people, 3 of 10 links");
    const done = sceneModel(scene.state.parse({ groups: [people], links: [{ id: "h", in: "people", shown: 10 }] }), { labels: true });
    expect(done.links.some((l) => l.newest)).toBe(false);
  });

  it("exposes its counts as checkable properties", () => {
    for (const name of ["groups.people.count", "groups.people.filled", "links.h.shown", "links.h.total"]) expect(matchProperty(scene, name)).toBeDefined();
  });

  it("writes {id} as live counts and names items", () => {
    expect(quoted("{kids} children, {h} games")).toEqual(["kids", "h"]);
    expect(fillIn("{kids} children", { kids: 4 })).toBe("4 children");
    expect([0, 1, 25, 26].map((i) => itemName("letters", i))).toEqual(["A", "B", "Z", "AA"]);
    expect(itemName("numbers", 4)).toBe("5");
  });
});
