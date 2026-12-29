import { describe, expect, it } from "vitest";
import { connect, MockBridge, text } from "./fixture.ts";
import { scratch } from "../../test/scratch.ts";
import { describeKits } from "@explore/engine";
import { builtInKits } from "../src/kits.ts";
import { instructions, INSTRUCTIONS_LIMIT } from "../src/instructions.ts";

describe("Explore Anything MCP server", () => {
  it("remembers the last workspace across server restarts", async () => {
    const first = await connect();
    await first.client.callTool({ name: "open_lesson", arguments: { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Carry over", plan: ["One"] } });
    const second = await connect();
    await second.client.callTool({ name: "read_activity", arguments: {} });
    expect(second.bridge.sent.at(-1)).toMatchObject({ op: "read_activity", workspace: "ws-1" });
  });

  it("exposes its tools and instructions", async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["act", "add_chapter", "add_steps", "find_lessons", "go_to_step", "list_kits", "open_lesson", "read_activity", "write_step"]);
    expect(client.getInstructions()).toMatch(/read_activity/);
    expect(client.getInstructions()).toMatch(/Open it right away/);
  });

  it("keeps instructions short enough that no agent cuts them off, with every kit", () => {
    // Claude Code shows only the first 4096 characters; what's past that never reaches the model.
    for (const presentation of ["open", "offer"] as const) expect(instructions(builtInKits, { presentation, theme: "system", homeView: "grid" }).length).toBeLessThanOrEqual(INSTRUCTIONS_LIMIT);
  });

  it("keeps each kit's detail small enough to arrive in one tool reply", () => {
    // Claude Code saves a reply over ~25k tokens to a file and the agent pages it back in;
    // sketch's schema once came to 96 KB, about 40k tokens on every sketch lesson.
    for (const kit of builtInKits) expect(JSON.stringify(describeKits(builtInKits, "full", [kit.id])).length, kit.id).toBeLessThan(40_000);
  });

  it("sends the teaching guide with a new lesson", async () => {
    const { client } = await connect();
    const result = (await client.callTool({ name: "open_lesson", arguments: { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Guided", plan: ["One"] } })) as { content: { text: string }[] };
    expect(result.content.at(-1)!.text).toMatch(/Start on the real thing/);
    expect(JSON.parse(text(result))).toMatchObject({ workspace: expect.any(String) });
  });

  it("opens an explainer with its own guide instead of the teaching guide", async () => {
    const { client, bridge } = await connect();
    const result = (await client.callTool({ name: "open_lesson", arguments: { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Sky", plan: ["Why blue"], form: "explainer" } })) as { content: { text: string }[] };
    expect(bridge.sent.at(-1)).toMatchObject({ op: "open_workspace", title: "Sky", figures: true });
    const guide = result.content.at(-1)!.text;
    expect(guide).toMatch(/How to make an explainer/);
    expect(guide).toMatch(/Open on the real thing/);
    expect(guide).not.toMatch(/Start on the real thing/);
    expect(client.getInstructions()).toMatch(/form: "explainer"/);
  });

  it("tailors instructions when the learner prefers to be asked", async () => {
    const { client } = await connect(new MockBridge(), { presentation: "offer", theme: "system", homeView: "grid" });
    expect(client.getInstructions()).toMatch(/asked first/);
  });

  it("lists kits as a summary, and in full on request", async () => {
    const { client } = await connect();
    const summary = JSON.parse(text(await client.callTool({ name: "list_kits", arguments: {} })));
    expect(summary[0].components[0]).toEqual({ kind: "test.dial", title: "Dial", goodFor: ["turning"] });
    const full = JSON.parse(text(await client.callTool({ name: "list_kits", arguments: { kinds: ["test.dial"], detail: "schema" } })));
    expect(full[0].components[0].state.properties.value).toBeDefined();
    expect(full[0].components[0].example).toEqual({ value: 1 });
  });

  it("searches icons by a few words, without listing them all", async () => {
    const { client } = await connect();
    const found = JSON.parse(text(await client.callTool({ name: "list_kits", arguments: { icons: "boiler" } })));
    expect(found.icons).toContain("water-heater");
    expect(found.icons.length).toBeLessThanOrEqual(10);
    expect(found.use).toMatch(/"kind": "icon"/);
  });

  it("opens a lesson with the session and defaults later calls to it", async () => {
    const { client, bridge } = await connect();
    await client.callTool({ name: "open_lesson", arguments: { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Dials", plan: ["Turn", "Read"] } });
    await client.callTool({ name: "read_activity", arguments: {} });
    // open_lesson also asks the app for saved lessons, to name a recent one on the same subject.
    const [open, list, read] = bridge.sent;
    expect(list).toEqual({ op: "list_lessons" });
    expect(open).toMatchObject({ op: "open_workspace", title: "Dials", plan: ["Turn", "Read"] });
    expect((open as { session?: string }).session).toMatch(/^[0-9a-f]{8}$/);
    expect(read).toEqual({ op: "read_activity", workspace: "ws-1" });
  });

  it("opens a lesson in chapters, and an explainer without them", async () => {
    const { client, bridge } = await connect();
    const base = { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Shares" };
    const chapters = [{ title: "What a share is", steps: ["Own a slice", "Set a price"] }, { title: "Does day trading work?", steps: ["Trade a day"] }];
    await client.callTool({ name: "open_lesson", arguments: { ...base, chapters } });
    expect(bridge.sent[0]).toMatchObject({ op: "open_workspace", chapters });
    await client.callTool({ name: "open_lesson", arguments: { ...base, form: "explainer", chapters: [chapters[0]] } });
    expect(bridge.sent.at(-1)).toMatchObject({ op: "open_workspace", figures: true, plan: ["Own a slice", "Set a price"] });
    expect(bridge.sent.at(-1)).not.toHaveProperty("chapters");
  });

  it("needs a plan for a new lesson", async () => {
    const { client, bridge } = await connect();
    const result = await client.callTool({ name: "open_lesson", arguments: { title: "Dials" } });
    expect(result.isError).toBe(true);
    expect(bridge.sent).toHaveLength(0);
  });

  it("asks for open_lesson first when no lesson is known", async () => {
    process.env.EXPLORE_HOME = scratch("test-empty");
    const { client, bridge } = await connect();
    const result = await client.callTool({ name: "read_activity", arguments: {} });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/open_lesson/);
    expect(bridge.sent).toHaveLength(0);
  });

  it("forwards a step as one write_step, with its content kept apart", async () => {
    const { client, bridge } = await connect();
    const content = { text: "Turn it.", controls: ["p"], changes: [{ do: "define", values: { p: { value: 1, min: 0, max: 2 } } }] };
    const result = await client.callTool({ name: "write_step", arguments: { workspace: "ws-1", step: "s1", ...content } });
    expect(result.isError).toBeFalsy();
    expect(bridge.sent[0]).toMatchObject({ op: "write_step", workspace: "ws-1", step: "s1", content: { text: "Turn it.", controls: ["p"] } });
  });

  it("rejects malformed steps through the schema, sending nothing", async () => {
    const { client, bridge } = await connect();
    const result = await client.callTool({ name: "write_step", arguments: { workspace: "ws-1", step: "s1", text: "Hi", changes: [{ do: "explode" }] } });
    expect(result.isError).toBe(true);
    expect(bridge.sent).toHaveLength(0);
  });

  it("adds follow-up steps", async () => {
    const { client, bridge } = await connect();
    await client.callTool({ name: "add_steps", arguments: { workspace: "ws-1", titles: ["Deeper"] } });
    expect(bridge.sent[0]).toEqual({ op: "add_steps", workspace: "ws-1", titles: ["Deeper"] });
    await client.callTool({ name: "add_chapter", arguments: { workspace: "ws-1", title: "Going further", steps: ["One", "Two"] } });
    expect(bridge.sent[1]).toEqual({ op: "add_chapter", workspace: "ws-1", title: "Going further", steps: ["One", "Two"] });
    await client.callTool({ name: "go_to_step", arguments: { workspace: "ws-1", step: "s2", set: { n: 6 } } });
    expect(bridge.sent[2]).toEqual({ op: "go_to_step", workspace: "ws-1", step: "s2", set: { n: 6 } });
  });

  it("passes app errors through with their issues", async () => {
    const bridge = new MockBridge(() => ({ ok: false, error: { code: "invalid", message: "Can't check that", issues: ["No component \"x\"."] } }));
    const { client } = await connect(bridge);
    const result = await client.callTool({ name: "act", arguments: { workspace: "ws-1", component: "x", action: "go" } });
    expect(result.isError).toBe(true);
    expect(text(result)).toBe("Can't check that\n- No component \"x\".");
  });
});

it("allows a direct long plan and forwards practice intent", async () => {
  const { client, bridge } = await connect();
  const args = { title: "Prices", plan: ["Set", "Compare", "Apply"] };
  const teaching = { goal: "Separate price and ownership", experience: "Change the price rule", evidence: "Classify a new store", limit: "One price cannot identify the owner", practice: true };
  for (const [name, input] of [
    ["open_lesson", { ...args, answer: "A rule sets the price, whoever owns it.", facts: ["Ownership and price rules are separate"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"] }],
    ["add_chapter", { workspace: "ws-1", title: args.title, steps: args.plan }],
  ] as const) {
    const count = bridge.sent.length;
    await client.callTool({ name, arguments: input });
    expect(bridge.sent.length).toBeGreaterThan(count);
    const before = bridge.sent.length;
    const response = await client.callTool({ name, arguments: { ...input, teaching } });
    expect(JSON.stringify(response.content)).toContain(teaching.evidence);
    expect(bridge.sent[before]).toMatchObject({ practice: true });
  }
});


it("asks for the explanation and its facts before a new lesson, and sends each step's picture as an image", async () => {
  const { client, bridge } = await connect();
  const bare = await client.callTool({ name: "open_lesson", arguments: { title: "Sky", plan: ["Why blue"] } });
  expect(bare.isError).toBe(true);
  expect(text(bare)).toMatch(/answer.*facts/);
  await client.callTool({ name: "open_lesson", arguments: { title: "Sky", plan: ["Why blue"], answer: "Air scatters blue light the most.", facts: ["Blue scatters more than red"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"] } });
  await client.callTool({ name: "write_step", arguments: { step: "s1", text: "Slowed 4\\u00d7." } });
  expect(bridge.sent.at(-1)).toMatchObject({ content: { text: "Slowed 4×." } });
  bridge.send = async () => ({ ok: true, result: { step: "s1", unwritten: [], picture: "data:image/jpeg;base64,AAAA" } });
  const step = (await client.callTool({ name: "write_step", arguments: { step: "s1", text: "Look up." } })) as { content: { type: string; text?: string; data?: string }[] };
  expect(step.content.map((c) => c.type)).toEqual(["text", "image", "text"]);
  expect(step.content[0]!.text).not.toContain("base64");
  expect(step.content[2]!.text).toContain("Blue scatters more than red");
});
