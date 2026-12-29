
// Tests never touch a real install: everything Explore Anything writes goes to a temp home.
process.env.EXPLORE_HOME = scratch("test");

import type { Request, Response } from "@explore/protocol";
import { defineComponent, defineKit, Settings } from "@explore/protocol";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import type { Bridge } from "../src/bridge.ts";
import { createExploreServer } from "../src/server.ts";
import { scratch } from "../../test/scratch.ts";

export const testKit = defineKit({
  id: "test",
  name: "Test",
  goodFor: ["testing"],
  components: [
    defineComponent({
      type: "dial",
      title: "Dial",
      goodFor: ["turning"],
      state: z.object({ value: z.number().default(0) }),
      display: z.object({ ticks: z.boolean().default(true) }),
      size: { cols: 2, rows: 2 },
      minWidth: 200,
      properties: { value: { type: "number", description: "Dial value" } },
      example: { value: 1 },
    }),
  ],
});

/** Records requests and answers with a canned response. */
export class MockBridge implements Bridge {
  readonly sent: Request[] = [];
  constructor(private readonly answer: (r: Request) => Response = (r) => ({ ok: true, result: r.op === "open_workspace" ? { workspace: "ws-1", title: r.title } : { done: r.op } })) {}
  async send(body: Request): Promise<Response> {
    this.sent.push(body);
    return this.answer(body);
  }
  close(): void {}
}

export async function connect(bridge = new MockBridge(), settings = Settings.parse({}), kits = [testKit]) {
  const server = createExploreServer({ kits, bridge, settings });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, bridge };
}

export function text(result: unknown): string {
  return ((result as { content: { text: string }[] }).content[0]?.text) ?? "";
}
