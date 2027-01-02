import { createWorkspace, record, toDocument, writeStep, Registry } from "@explore/engine";
import type { Request, Response, Workspace } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { connect, MockBridge, testKit, text } from "./fixture.ts";

const registry = new Registry([testKit]);
const step = { text: "Turn it.", changes: [{ do: "add" as const, items: [{ id: "d", kind: "test.dial", state: {}, display: {} }] }] };

/** A saved lesson the learner spent `minutes` in, `daysAgo` days ago. */
function saved(title: string, { topic, daysAgo = 1, minutes = 10 }: { topic?: string; daysAgo?: number; minutes?: number } = {}): Workspace {
  const opened = new Date(Date.now() - daysAgo * 86_400_000);
  let ws = createWorkspace(title, ["One", "Two"], { now: opened, ...(topic ? { topic } : {}) });
  ws = writeStep(ws, "s1", step, registry).workspace;
  ws = record(ws, { kind: "moved", target: "s1", summary: "Looked." }, new Date(opened.getTime() + minutes * 60_000));
  return { ...ws, updatedAt: ws.activity.at(-1)!.at };
}

/** The app: opens lessons as ws-new and lists the saved ones. */
const app = (lessons: Workspace[]) =>
  new MockBridge((r: Request): Response => {
    if (r.op === "list_lessons") return { ok: true, result: { documents: lessons.map((l) => toDocument(l, [testKit])) } };
    if (r.op === "open_workspace") return { ok: true, result: { workspace: r.workspace ?? "ws-new", title: r.title } };
    return { ok: true, result: {} };
  });

const texts = (result: unknown) => (result as { content: { text: string }[] }).content.map((c) => c.text);

describe("lessons the learner already has", () => {
  it("open_lesson names a recent lesson on the same topic, before the guide", async () => {
    const old = saved("Shortages", { topic: "Supply and demand" });
    const { client, bridge } = await connect(app([old]));
    const result = await client.callTool({ name: "open_lesson", arguments: { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Surpluses", topic: "Supply and demand", plan: ["One"] } });
    expect(bridge.sent[0]).toMatchObject({ op: "open_workspace", topic: "Supply and demand" });
    const [, notice] = texts(result);
    expect(notice).toMatch(/recent lesson on this: "Shortages"/);
    expect(notice).toContain(`workspace: "${old.id}"`);
    expect(notice).toMatch(/add_chapter/);
    // A week-old lesson once took the place of a better plan, made for what they'd just asked.
    expect(notice).toMatch(/Only if they asked to go back[^]*Otherwise carry on with this one/);
  });

  it("says nothing for a new subject, an old lesson, or a reopened one", async () => {
    const lessons = [saved("Tides"), saved("Supply and demand", { daysAgo: 30 })];
    for (const args of [{ title: "Supply and demand shifts", plan: ["One"] }, { title: "Fractions", plan: ["One"] }, { workspace: lessons[0]!.id }]) {
      const { client } = await connect(app(lessons));
      const result = await client.callTool({ name: "open_lesson", arguments: args });
      expect(texts(result).join("\n")).not.toMatch(/recent lesson/);
    }
  });

  it("still opens the lesson when the app can't list lessons", async () => {
    const { client } = await connect(new MockBridge((r) => (r.op === "list_lessons" ? { ok: false, error: { code: "invalid", message: "unknown op" } } : { ok: true, result: { workspace: "ws-1" } })));
    const result = await client.callTool({ name: "open_lesson", arguments: { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Tides", plan: ["One"] } });
    expect(result.isError).toBeFalsy();
  });

  it("find_lessons returns matches with progress, to reopen with open_lesson", async () => {
    const lessons = [saved("Elasticity", { topic: "Supply and demand" }), saved("Handshakes", { daysAgo: 2 })];
    const { client } = await connect(app(lessons));
    const found = JSON.parse(text(await client.callTool({ name: "find_lessons", arguments: { query: "demand" } })));
    expect(found.lessons).toEqual([{ workspace: lessons[0]!.id, title: "Elasticity", topic: "Supply and demand", progress: "Step 1 of 2", lastOpened: expect.any(String) }]);
    const recent = JSON.parse(text(await client.callTool({ name: "find_lessons", arguments: {} })));
    expect(recent.lessons.map((l: { title: string }) => l.title)).toEqual(["Elasticity", "Handshakes"]);
    expect(text(await client.callTool({ name: "find_lessons", arguments: { query: "tides" } }))).toMatch(/No saved lesson matches/);
  });
});
