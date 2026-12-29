import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { expect, it } from "vitest";
import { createWorkspace, fromShared, packLesson, Registry, toShared, unpackLesson, writeStep } from "../engine/src/index.ts";
import type { StepDraft } from "../protocol/src/index.ts";
import { builtInKits } from "../server/src/kits.ts";

const registry = new Registry(builtInKits);
type File = { title: string; plan: string[]; steps: StepDraft[]; figures?: boolean };
/** Every example that ships, built the way an agent writes it. */
const files = execFileSync("git", ["ls-files", "kits/*/examples/*.json", "docs/examples/*.json", "docs/figures/*.json"], { encoding: "utf8", cwd: new URL("..", import.meta.url).pathname }).trim().split("\n");
function built(file: string) {
  const lesson = JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8")) as File;
  let ws = createWorkspace(lesson.title, lesson.plan, { figures: lesson.figures === true });
  lesson.steps.forEach((step, i) => (ws = writeStep(ws, ws.plan[i]!.id, step, registry).workspace));
  return ws;
}

it.each(files)("%s survives a trip through a link", async (file) => {
  const ws = built(file);
  const link = await packLesson(toShared(ws));
  expect(link).toMatch(/^[A-Za-z0-9_-]+$/);
  // Short enough for a chat message, a tweet's link or an issue comment.
  expect(link.length).toBeLessThan(16_000);
  const back = fromShared(await unpackLesson(link), registry);
  const plain = (steps: typeof ws.steps) => Object.values(steps).map(({ revision: _r, ...s }) => s);
  expect(plain(back.steps)).toEqual(plain(ws.steps));
  expect(back.plan.map((p) => [p.id, p.title])).toEqual(ws.plan.map((p) => [p.id, ws.steps[p.id]!.title]));
});

it("leaves the learner behind", () => {
  const ws = built("docs/examples/area.json");
  const step = ws.plan[0]!.id;
  const used = { ...ws, tasks: { [step]: { done: true, attempts: 3, picked: [1], revision: 0 } }, lastSeen: { secret: 42 }, viewed: { [step]: 0 } };
  const text = JSON.stringify(toShared(used));
  for (const word of [ws.id, ws.createdAt, "secret", "attempts", "picked", "viewed", "activity"]) expect(text).not.toContain(word);
  expect(fromShared(toShared(used), registry).tasks).toEqual({});
});

it("shares only what's written", () => {
  const ws = built("docs/examples/area.json");
  const last = ws.plan.at(-1)!.id;
  const { [last]: _gone, ...steps } = ws.steps;
  const shared = toShared({ ...ws, steps });
  expect(shared.steps.map((s) => s.id)).not.toContain(last);
  expect(() => toShared(createWorkspace("Empty", ["One"]))).toThrow(/Nothing/);
});

it("refuses links that are damaged, hostile or from the future", async () => {
  const good = await packLesson(toShared(built("docs/examples/area.json")));
  await expect(unpackLesson(good.slice(0, 200))).rejects.toThrow(/damaged/);
  await expect(unpackLesson("1!!!")).rejects.toThrow(/damaged/);
  await expect(unpackLesson("")).rejects.toThrow();
  await expect(unpackLesson(`2${good.slice(1)}`)).rejects.toThrow(/newer/);
  // 40 MB of the same letter packs into a few KB.
  const bomb = "1" + deflateRawSync(JSON.stringify("a".repeat(40_000_000))).toString("base64url");
  await expect(unpackLesson(bomb)).rejects.toThrow(/damaged/);
  expect(() => fromShared({ title: "x" }, registry)).toThrow(/isn't an Explore Anything lesson/);
  const lesson = (await unpackLesson(good)) as { steps: { content: { changes: unknown[] } }[] };
  lesson.steps[0]!.content.changes = [{ do: "add", items: [{ kind: "nope.thing", id: "a", state: {} }] }];
  expect(() => fromShared(lesson, registry)).toThrow();
});
