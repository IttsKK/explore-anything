import { expect, it } from "vitest";
import { Registry, createWorkspace, writeStep, buildStage, applyChanges } from "@explore/engine";
import { compose, componentHelp, componentNames } from "../src/composition.ts";
import { builtInKits } from "../src/kits.ts";
import { connect, MockBridge, text } from "./fixture.ts";

const registry = new Registry(builtInKits);
const draft = { text: "Try the control." };
function render(source: string) {
  const result = writeStep(createWorkspace("Test", ["Explore"]), "s1", compose(source, draft), registry, true);
  return buildStage(result.workspace, "s1", registry);
}
it.each(componentNames)("renders the public %s example through the lesson engine", (tag) => {
  const guide = componentHelp(tag)!;
  const stage = render(guide.example);
  expect(stage.items[0]?.kind).toBe(guide.kind);
  const [name, value] = Object.entries(stage.values).find(([, v]) => !v.measured)!;
  const changed = applyChanges(stage, [{ do: "set", values: { [name]: value.max } }], registry).stage;
  expect(changed.items).not.toEqual(stage.items);
});
it("sets categorical ranges and centers the live point", () => {
  const stage = render(
    '<Plot xCategories={["A","B"]} yCategories={["X","Y"]}><Choice name="a" choices={["A","B"]}/><Point x={a+0.5} y={1.5}/></Plot>',
  );
  expect(stage.items[0]?.state).toMatchObject({ xRange: [0, 2], yRange: [0, 2], points: [{ x: 0.5, y: 1.5 }] });
});
it.each([
  "<Plot onClick={alert(1)}/>",
  "<Plot {...config}/>",
  "<Plot><script/></Plot>",
  "<Plot><Point x={a.b} y={2}/></Plot>",
  '<Plot id="a" id="b"/>',
  "<Plot><Point x={f()} y={1}/></Plot>",
  '<Flow><Slider name="a"/><Slider name="a"/></Flow>',
])("rejects %s", (s) => expect(() => compose(s, draft)).toThrow());
it("keeps source out of bridge requests", async () => {
  const { client, bridge } = await connect(new MockBridge(), undefined, builtInKits);
  const guide = JSON.parse(text(await client.callTool({ name: "list_kits", arguments: { component: "Flow" } })));
  await client.callTool({
    name: "write_step",
    arguments: { workspace: "ws-1", step: "s1", text: "Watch.", visual: guide.example },
  });
  expect(bridge.sent[0]).toMatchObject({ op: "write_step", content: { controls: ["travel"] } });
  expect(JSON.stringify(bridge.sent)).not.toContain("<Flow");
  const tool = (await client.listTools()).tools.find((t) => t.name === "write_step")!;
  expect(Buffer.byteLength(JSON.stringify(tool))).toBeLessThan(7500);
});

it("replaces a component on the next step without stale bindings or duplicate IDs", () => {
  const ws = createWorkspace("Cap", ["Explore", "Change"]);
  const source = componentHelp("Market")!.example;
  const first = writeStep(ws, "s1", compose(source, draft), registry, true);
  const next = writeStep(
    first.workspace,
    "s2",
    compose(source.replace("<Market ", '<Market replace="market" '), draft),
    registry,
    true,
  );
  const stage = buildStage(next.workspace, "s2", registry);
  expect(stage.items.map((i) => i.id)).toEqual(["market"]);
  expect(stage.bindings).toHaveLength(1);
  const revised = writeStep(
    first.workspace,
    "s1",
    compose('<Market demand="100-p" supply="50" xRange={[0,100]} yRange={[0,100]}/>', { ...draft, revise: true }),
    registry,
    true,
  );
  expect(revised.step).toMatchObject({ controls: [], readouts: [] });
});

it("supports a named clock and live formula without running source code", () => {
  const stage = render(
    '<Plot><Play name="time" max={2} seconds={5}/><Point x={time} y={time**2}/><Output name="square" expr="time^2" label="Square"/></Plot>',
  );
  const end = applyChanges(stage, [{ do: "set", values: { time: 2 } }], registry).stage;
  expect(end.items[0]?.state.points).toMatchObject([{ x: 2, y: 4 }]);
});

it("preserves threshold semantics below, at and above the target", async () => {
  const { goalMet, modelOf } = await import("@explore/engine");
  const { client, bridge } = await connect(new MockBridge(), undefined, builtInKits);
  await client.callTool({
    name: "write_step",
    arguments: {
      workspace: "ws-1",
      step: "s1",
      text: "Try a lower cap.",
      visual: componentHelp("Market")!.example,
      task: { type: "goal", prompt: "Leave at least 30 tickets of unmet demand.", when: "gap >= 30" },
    },
  });
  const request = bridge.sent[0];
  if (request?.op !== "write_step") throw Error("Missing request");
  const { workspace, step } = writeStep(createWorkspace("Prices", ["Try"]), "s1", request.content, registry, true);
  const model = modelOf(buildStage(workspace, "s1", registry));
  const task = step.task;
  if (task?.type !== "goal") throw Error("Missing goal");
  for (const gap of [29, 30, 31, 60]) {
    expect(goalMet(task, { gap }, model, () => undefined).met).toBe(gap >= 30);
  }
});

it("keeps companion readings for a threshold, with explicit opt-out", () => {
  const source = componentHelp("Market")!.example.replace(
    "</Market>",
    '<Output name="sold" property="traded" label="Tickets sold"/></Market>',
  );
  const first = writeStep(createWorkspace("Prices", ["Watch", "Try"]), "s1", compose(source, draft), registry, true);
  const next = {
    text: "Try the cap.",
    controls: ["cap"],
    task: { type: "goal" as const, prompt: "Leave at least 30 unmet.", when: "gap >= 30" },
  };
  expect(writeStep(first.workspace, "s2", next, registry, true).step.readouts.map((r) => r.of)).toEqual([
    "gap",
    "sold",
  ]);
  expect(writeStep(first.workspace, "s2", { ...next, readouts: [] }, registry, true).step.readouts).toEqual([]);
});

it("warns about a fixed caption beside a moving result, but allows a fixed comparison", () => {
  const source = componentHelp("Market")!.example;
  const warnings = (text: string) => writeStep(createWorkspace("Cap",["Try"]), "s1", compose(source,{text}),registry,true).warnings.join(" ");
  expect(warnings("At a **$7** cap, {gap} tickets are missing.")).toContain("use {cap}");
  expect(warnings("Start at $7. The gap is {gap}.")).not.toContain("use {cap}");
  expect(warnings("At {cap}, {gap} tickets are missing.")).not.toContain("use {cap}");
});

it("keeps capacity fixed as the crowd shrinks through the last ten applicants", () => {
  const stage = render('<Counts><Slider name="price" label="Price" min={10} max={50} step={1} value={30}/><Group shape="person" count={60-price} filled={10} label="One icon per ten fans"/></Counts>');
  for (const price of [30, 48, 49, 50, 49, 30]) {
    const frame = applyChanges(stage, [{ do: "set", values: { price } }], registry).stage;
    expect(frame.items[0]?.state.groups).toMatchObject([{ count: 60 - price, filled: 10, layout: "grid" }]);
  }
});
