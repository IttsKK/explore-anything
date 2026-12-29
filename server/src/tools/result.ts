import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Response } from "@explore/protocol";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export function ok(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }] };
}

export function fail(message: string, issues?: string[]): CallToolResult {
  const text = issues?.length ? `${message}\n${issues.map((i) => `- ${i}`).join("\n")}` : message;
  return { content: [{ type: "text", text }], isError: true };
}

export function fromResponse(response: Response): CallToolResult {
  return response.ok ? ok(response.result) : fail(response.error.message, response.error.issues);
}

/** A written step's reply, with the picture of it (if the window could take one) as an image to look at. */
export function withPicture(response: Response, say: (result: { unwritten?: string[]; claims?: string[] }) => string): CallToolResult {
  if (!response.ok || !response.result || typeof response.result !== "object") return fromResponse(response);
  const { picture, claims, ...rest } = response.result as { picture?: unknown; unwritten?: string[]; claims?: string[] };
  const out = ok(rest);
  const [, mimeType, data] = /^data:(image\/(?:jpeg|png|webp));base64,([\w+/=]+)$/.exec(typeof picture === "string" ? picture : "") ?? [];
  // For reviewing runs of agents (scripts/coverage.mjs): what each was shown, in order.
  const keep = process.env.EXPLORE_KEEP_PICTURES;
  if (keep && data) writeFileSync(join(keep, `${Date.now()}.jpg`), Buffer.from(data, "base64"));
  if (mimeType && data) out.content.push({ type: "image", mimeType, data }, { type: "text", text: say({ ...rest, ...(claims ? { claims } : {}) }) });
  return out;
}
