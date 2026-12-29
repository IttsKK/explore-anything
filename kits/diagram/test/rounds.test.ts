import { describe, expect, it } from "vitest";
import { layoutScene } from "../src/scene/layout.ts";
import { patternPairs, roundCount, roundShown, roundsOf } from "../src/scene/links.ts";
import { endTargets, sceneModel } from "../src/scene/model.ts";
import { placeLinks } from "../src/scene/paths.ts";
import { scene } from "../src/scene/spec.ts";

const key = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
const model = (link: Record<string, unknown>, count = 6) =>
  sceneModel(scene.state.parse({ groups: [{ id: "teams", count, layout: "circle", shape: "person", itemLabels: "letters" }], links: [{ id: "games", in: "teams", ...link }] }), { labels: true });
const errors = (link: Record<string, unknown>) => {
  const r = scene.state.safeParse({ groups: [{ id: "a", count: 6 }, { id: "b", count: 3 }], links: [{ id: "l", in: "a", ...link }] });
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("round-robin rounds", () => {
  for (let n = 0; n <= 20; n++) {
    it(`splits every game of ${n} into ${roundCount(n)} rounds where nobody plays twice`, () => {
      const rounds = roundsOf(n);
      expect(rounds).toHaveLength(n < 2 ? 0 : n % 2 === 0 ? n - 1 : n);
      const seen = new Set<string>();
      for (const r of rounds) {
        const players = r.pairs.flat();
        expect(new Set(players).size).toBe(players.length);
        expect(r.pairs).toHaveLength(Math.floor(n / 2));
        // Even: everyone plays. Odd: exactly one bye, and the bye isn't playing.
        if (n % 2 === 0) expect(r.bye).toBeUndefined();
        else expect(players).not.toContain(r.bye);
        expect(players.length + (r.bye === undefined ? 0 : 1)).toBe(n);
        for (const [a, b] of r.pairs) {
          expect(a).not.toBe(b);
          expect(seen.has(key(a, b))).toBe(false);
          seen.add(key(a, b));
        }
      }
      expect(seen.size).toBe((n * (n - 1)) / 2 + 0);
      // With an odd count everyone sits out exactly once.
      if (n % 2 === 1 && n > 1) expect(new Set(rounds.map((r) => r.bye)).size).toBe(n);
    });
  }

  it("keeps each slot's game turning one place a round, so the picture rotates", () => {
    for (const n of [5, 6, 7, 8]) {
      const rounds = roundsOf(n);
      const turning = n % 2 === 0 ? n - 1 : n;
      for (let r = 0; r + 1 < rounds.length; r++) {
        const now = rounds[r]!;
        const next = rounds[r + 1]!;
        expect(next.slots).toEqual(now.slots);
        now.pairs.forEach(([a, b], i) => {
          const [c, d] = next.pairs[i]!;
          expect(c).toBe((a + 1) % turning);
          // The fixed seat (last item, even counts) stays put.
          expect(d).toBe(b === n - 1 && n % 2 === 0 ? b : (b + 1) % turning);
        });
      }
    }
  });

  it("orders a whole 'rounds' set round by round: the same games as all-pairs", () => {
    const pairs = patternPairs({ pattern: "rounds" }, 4);
    expect(pairs.map(([a, b]) => key(a, b)).sort()).toEqual(patternPairs({ pattern: "all-pairs" }, 4).map(([a, b]) => key(a, b)).sort());
    expect(pairs.slice(0, 2).flat().sort()).toEqual([0, 1, 2, 3]);
  });

  it("reads a round from a live value: nearest whole round, 0 for none, held at the last", () => {
    expect([0, 0.4, 0.6, 2.4, 2.6, 5, 9, -1].map((r) => roundShown(r, 6))).toEqual([0, 0, 1, 2, 3, 5, 5, 0]);
  });
});

describe("one round at a time", () => {
  it("draws just that round's games, keyed by slot, and publishes the round", () => {
    const m = model({ pattern: "rounds", round: 2 });
    expect(m.links).toHaveLength(3);
    expect(m.links.every((l) => l.glides)).toBe(true);
    expect(m.links.map((l) => l.key)).toEqual(["games:slot0", "games:slot1", "games:slot2"]);
    expect(m.values).toMatchObject({ "links.games.shown": 3, "links.games.total": 15, "links.games.round": 2, "links.games.rounds": 5, "links.games.bye": 0 });
    // The next round keeps the same keys, so each game glides instead of redrawing.
    expect(model({ pattern: "rounds", round: 3 }).links.map((l) => l.key)).toEqual(m.links.map((l) => l.key));
    expect(m.counts.games).toBe(3);
  });

  it("dims whoever has a bye with an odd count", () => {
    const m = model({ pattern: "rounds", round: 3 }, 5);
    expect(m.values["links.games.bye"]).toBe(3);
    expect(m.items.filter((i) => i.out).map((i) => i.name)).toEqual(["C"]);
    expect(m.links).toHaveLength(2);
    expect(model({ pattern: "rounds", round: 0 }, 5).links).toHaveLength(0);
    expect(model({ pattern: "rounds", round: 0 }, 5).items.some((i) => i.out)).toBe(false);
  });

  it("aims each game's gliding ends at its items", () => {
    const m = model({ pattern: "rounds", round: 1 });
    const layout = layoutScene(m.groups, 500, 400);
    const ends = endTargets(m, layout);
    const [first] = m.links;
    const a = layout.groups[0]!.items[0]!;
    expect(first!.a).toBe("teams:0");
    expect(ends["end:games:slot0:a.x"]).toBe(a.x);
    expect(ends["end:games:slot0:a.y"]).toBe(a.y);
    expect(Object.keys(ends)).toHaveLength(m.links.length * 4);
  });
});

describe("tapping a person isolates their links", () => {
  it("offers taps on all-pairs and rounds within a group, not other patterns or when switched off", () => {
    expect(model({ pattern: "all-pairs" }).taps.get("teams:2")).toEqual(["games"]);
    expect(model({ pattern: "rounds" }).taps.size).toBe(6);
    expect(model({ pattern: "ring" }).taps.size).toBe(0);
    expect(model({ pattern: "all-pairs", tap: false }).taps.size).toBe(0);
  });

  it("lights the focused item's links and fades the rest", () => {
    const m = model({ pattern: "all-pairs", focus: 3 });
    expect([...m.focused]).toEqual(["teams:2"]);
    const lit = m.links.filter((l) => l.lit);
    expect(lit).toHaveLength(5);
    expect(lit.every((l) => l.a === "teams:2" || l.b === "teams:2")).toBe(true);
    expect(m.links.filter((l) => l.faded)).toHaveLength(10);
    expect(m.values).toMatchObject({ "links.games.focus": 3, "links.games.focused": 5 });
    // Placed with the faded web at the back and the lit links over it.
    const placed = placeLinks(m, () => ({ x: 0, y: 0 }), 20, () => 0);
    expect(placed.slice(-5).every((l) => l.link.lit)).toBe(true);
  });

  it("clears with 0 or an item the group doesn't have, and publishes 0", () => {
    for (const focus of [0, 9]) {
      const m = model({ pattern: "all-pairs", focus });
      expect(m.links.some((l) => l.faded || l.lit)).toBe(false);
      expect(m.values["links.games.focus"]).toBe(0);
    }
  });

  it("only lets the newest of a reveal stand out when it's one of the focused item's", () => {
    expect(model({ pattern: "all-pairs", shown: 7, focus: 1 }).links.some((l) => l.newest)).toBe(false);
    expect(model({ pattern: "all-pairs", shown: 7, focus: 2 }).links.at(-1)!.newest).toBe(true);
  });

  it("tags each of the focused item's games with its round when every round is drawn", () => {
    const m = model({ pattern: "rounds", focus: 1 });
    const tags = m.links.filter((l) => l.lit).map((l) => l.tag);
    expect(tags.sort()).toEqual(["R1", "R2", "R3", "R4", "R5"]);
    expect(m.links.filter((l) => !l.lit).every((l) => l.tag === undefined)).toBe(true);
    // Too many to tag cleanly: no tags.
    expect(model({ pattern: "rounds", focus: 1 }, 18).links.some((l) => l.tag)).toBe(false);
    // In a single round, the focused item's one game is lit, without a tag.
    const one = model({ pattern: "rounds", round: 2, focus: 1 });
    expect(one.links.filter((l) => l.lit)).toHaveLength(1);
    expect(one.links.some((l) => l.tag)).toBe(false);
  });
});

describe("rounds and focus in the schema", () => {
  it("explains misuse plainly", () => {
    expect(errors({ pattern: "rounds", to: "b" })[0]).toMatch(/into rounds; leave 'to' out/);
    expect(errors({ pattern: "all-pairs", round: 2 })[0]).toMatch(/'round' goes with pattern 'rounds'/);
    expect(errors({ pattern: "rounds", round: 2, focus: 1 })).toEqual([]);
    expect(errors({ focus: -1 })).not.toEqual([]);
  });
});
