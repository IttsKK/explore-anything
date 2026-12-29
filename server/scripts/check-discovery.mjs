// Exercise the actual bundle without starting an app or reading a user's install.
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const home = mkdtempSync(join(tmpdir(), "exa-discovery-"));
const client = new Client({ name: "bundle-check", version: "1" });
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [process.argv[2] ?? fileURLToPath(new URL("../dist/server.mjs", import.meta.url))],
    env: { EXPLORE_HOME: home },
  }));
  const lookup = async (args) => {
    const reply = await client.callTool({ name: "list_kits", arguments: args });
    assert(!reply.isError, reply.content[0].text);
    return JSON.parse(reply.content[0].text);
  };
  const catalogue = JSON.parse(readFileSync(new URL("../src/showcases.json", import.meta.url), "utf8"));
  const questions = JSON.parse(readFileSync(new URL("../../docs/kits/coverage.json", import.meta.url), "utf8")).questions;
  for (const {id} of catalogue) {
    const question = questions.find(q => q.showcase === id);
    assert(question, "Missing coverage question for " + id);
    const info = await lookup({ recipe: id });
    // Sketch's recipes are there for the asking; a question is offered a live scene instead (tools/kits.ts).
    const offered = info.items.some((item) => item.kind === "sketch.drawing") ? "scene.live" : id;
    for (const query of [question.question, question.paraphrase]) {
      const results = await lookup({ query });
      assert(results.slice(0, 3).some(result => result.id === offered), query + " missed " + offered);
    }
    assert(info.controls?.length && info.exampleChange, id + " needs an adjustable control");
    console.log("Verified showcase", id);
  }
  assert.equal((await lookup({ recipe: "four-stroke" })).inputs.deg.max, 720);
} finally {
  await client.close();
  rmSync(home, { recursive: true, force: true });
}
