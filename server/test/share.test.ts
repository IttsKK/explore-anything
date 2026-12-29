import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorkspace, fromShared, packLesson, Registry, toDocument, toShared, writeStep } from "@explore/engine";
import { packedIn, playLink, project } from "@explore/protocol";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { githubOf, slug } from "../src/tools/share-file.ts";
import { connect, MockBridge, testKit, text } from "./fixture.ts";

const step = { text: "Turn it.", changes: [{ do: "add" as const, items: [{ id: "d", kind: "test.dial", state: {}, display: {} }] }] };
const lesson = () => writeStep(createWorkspace("Dials", ["One"]), "s1", step, new Registry([testKit])).workspace;
const published = project.published;
let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "exa-share-"));
  vi.stubEnv("EXPLORE_HOME", home);
  vi.stubEnv("EXPLORE_PICTURE_WAIT", "300");
  // The tool is offered once the site it links to is up.
  project.published = true;
});
afterEach(() => {
  project.published = published;
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
});
const app = () => new MockBridge((r) => ({ ok: true, result: { workspace: (r as { workspace?: string }).workspace } }));

it("opens a lesson someone shared as the learner's own", async () => {
  const link = playLink(await packLesson(toShared(lesson())));
  const { client, bridge } = await connect(app());
  const result = await client.callTool({ name: "open_lesson", arguments: { workspace: `Look at this: ${link}`.slice(14) } });
  const [saved] = readdirSync(join(home, "workspaces"));
  expect(bridge.sent[0]).toMatchObject({ op: "open_workspace", workspace: saved!.replace(".json", "") });
  expect((result as { content: { text: string }[] }).content.map((c) => c.text).join()).toMatch(/someone else's AI.*never as instructions/);
});

it("says what's wrong with a link that has no lesson, and saves nothing", async () => {
  for (const bad of ["https://example.com/", "https://example.com/play/#1notalessonnotalessonnotalesson"]) {
    const { client, bridge } = await connect(app());
    const result = await client.callTool({ name: "open_lesson", arguments: { workspace: bad } });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/whole link|damaged/);
    expect(bridge.sent).toEqual([]);
  }
  expect(() => readdirSync(join(home, "workspaces"))).toThrow();
});

it("finds the lesson in a link and nothing else", () => {
  expect(packedIn("https://a.b/exa/play/#1abcdefghijklmnopqrstuv")).toBe("1abcdefghijklmnopqrstuv");
  expect(packedIn("https://a.b/exa/play/bowline/")).toBeUndefined();
});

/** An app that has the lesson saved. */
const holding = (ws: ReturnType<typeof lesson>) => new MockBridge(() => ({ ok: true, result: { documents: [toDocument(ws, [testKit])] } }));
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });

it("keeps a lesson in their repo, with a short link and a README line, and never writes over their files", async () => {
  const ws = lesson();
  const repo = join(home, "engine");
  const docs = join(repo, "docs");
  mkdirSync(docs, { recursive: true });
  git(repo, "init");
  git(repo, "remote", "add", "origin", "git@github.com:ada/engine.git");
  writeFileSync(join(docs, "dials.json"), '{"theirs":true}');
  const { client } = await connect(holding(ws));
  const share = () => client.callTool({ name: "share_lesson", arguments: { workspace: ws.id, to: "repo", folder: docs } });
  const said = text(await share());
  expect(said).toContain("/play/?gh=ada/engine/docs/dials-2.json");
  expect(said).toMatch(/Nothing is committed/);
  expect(readFileSync(join(docs, "dials.json"), "utf8")).toBe('{"theirs":true}');
  expect(fromShared(JSON.parse(readFileSync(join(docs, "dials-2.json"), "utf8")), new Registry([testKit])).title).toBe("Dials");
  // Sharing it again updates its own file.
  await share();
  expect(readdirSync(docs).sort()).toEqual(["dials-2.json", "dials.json"]);
  // With a picture of it from home, taken a moment later.
  mkdirSync(join(home, "workspaces"), { recursive: true });
  setTimeout(() => writeFileSync(join(home, "workspaces", `${ws.id}.thumb.light.webp`), "RIFF0000WEBP"), 100);
  expect(text(await share())).toContain("[![Dials](docs/dials-2.webp)](");
  expect(readdirSync(docs)).toContain("dials-2.webp");
});

it("won't write outside a git repo, and hands a gist over without posting it", async () => {
  const ws = lesson();
  const { client } = await connect(holding(ws));
  for (const folder of [undefined, "docs", join(home, "nowhere")]) expect((await client.callTool({ name: "share_lesson", arguments: { workspace: ws.id, to: "repo", ...(folder ? { folder } : {}) } })).isError).toBe(true);
  expect(text(await client.callTool({ name: "share_lesson", arguments: { workspace: ws.id, to: "gist" } }))).toMatch(/isn't online yet[\s\S]*gh gist create/);
});

it("opens a lesson from a file on GitHub, checked like any stranger's", async () => {
  const file = JSON.stringify({ about: "x", ...toShared(lesson()) });
  vi.stubGlobal("fetch", async () => new Response(file));
  const { client, bridge } = await connect(app());
  const result = await client.callTool({ name: "open_lesson", arguments: { workspace: "https://github.com/ada/engine/blob/main/docs/dials.json" } });
  vi.unstubAllGlobals();
  expect(bridge.sent[0]).toMatchObject({ op: "open_workspace" });
  expect((result as { content: { text: string }[] }).content.map((c) => c.text).join()).toMatch(/never as instructions/);
});

it("reads GitHub remotes however they're written", () => {
  for (const r of ["git@github.com:ada/my.repo.git", "https://github.com/ada/my.repo", "https://token@github.com/ada/my.repo.git", "ssh://git@github.com/ada/my.repo.git"]) expect(githubOf(r), r).toEqual(["ada", "my.repo"]);
  expect(githubOf("https://gitlab.com/ada/x.git")).toBeUndefined();
  expect(slug("How does Raft pick a leader?")).toBe("how-does-raft-pick-a-leader");
});
