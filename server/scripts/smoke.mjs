// Smoke test: drives the bundled MCP server like an agent would, against the real app.
// Run: pnpm --filter @explore/server smoke   (builds nothing; run `pnpm build` first)

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL("../dist/server.mjs", import.meta.url).pathname],
  // Set EXPLORE_APP to a built Explore Anything.app to test against a local build.
  env: { ...process.env },
});
const client = new Client({ name: "e2e", version: "0" });
await client.connect(transport);
const text = (r) => r.content.map((c) => c.text).join("\n");
const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  console.log(`\n## ${name}${r.isError ? " (ERROR)" : ""}\n` + text(r).slice(0, 700));
  return r;
};
const instr = client.getInstructions?.() ?? "";
console.log("instructions chars:", instr.length);
console.log("tools:", (await client.listTools()).tools.map((t) => t.name).join(", "));
await call("list_kits", {});
const opened = await call("open_workspace", { title: "Triangle and sine" });
await call("apply", {
  steps: [
    { do: "add", items: [
      { id: "tri", kind: "math.geometry", region: { col: 1, cols: 2 }, state: { points: [ { id: "A", x: 0, y: 0 }, { id: "B", x: 4, y: 0 }, { id: "C", x: 4, y: 3, draggable: true } ], segments: [ { from: "A", to: "B" }, { from: "B", to: "C" }, { from: "C", to: "A" } ], angles: [ { at: "A", from: "B", to: "C", showValue: true } ] } },
      { id: "wave", kind: "math.plot", region: { col: 3, cols: 2 }, state: { functions: [ { expr: "sin(x)", label: "y = sin x" } ], points: [ { id: "P", x: 0.64, on: 0 } ], xRange: [0, 3.2], yRange: [-0.2, 1.2] } },
    ] },
    { do: "bind", binding: { from: { component: "tri", property: "angles.BAC.degrees" }, to: { component: "wave", input: "points.P.x" }, map: "v*pi/180" } }
  ],
});
await call("apply", { steps: [ { do: "remove", ids: ["nope"] } ] });
await new Promise((r) => setTimeout(r, 2500));
await call("read_activity", {});
await client.close();
