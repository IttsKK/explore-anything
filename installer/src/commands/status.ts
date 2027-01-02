import { inOrder } from "../agents.ts";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { log, note } from "@clack/prompts";
import { readRecord } from "../record.ts";
import { readAccept } from "../remote.ts";

export async function status(): Promise<void> {
  const record = await readRecord();
  if (!record) {
    log.info("Explore Anything isn't set up on this machine. Run `npx explore-anything setup`.");
    return;
  }
  const mark = (ok: boolean) => (ok ? "✓" : "–");
  const tilde = (p: string) => (p.startsWith(homedir()) ? "~" + p.slice(homedir().length) : p);
  const lines = [
    `Version     ${record.version}`,
    record.remoteApp
      ? `App         on another computer: ${record.remoteApp}`
      : `App         ${record.appPath ? `${tilde(record.appPath)}${existsSync(record.appPath) ? "" : " (missing)"}` : "not installed: lessons open in your browser"}`,
    `Server      ${tilde(record.serverPath)}${existsSync(record.serverPath) ? "" : " (missing)"}`,
    "",
    ...inOrder(record.agents).map((a) => `${a.name.padEnd(20)} ${mark(a.mcp)} MCP   ${mark(!!a.skill)} skill`),
  ];
  const accept = await readAccept();
  lines.push("", `Remote      ${accept ? `on: agents on other computers can open lessons here (${accept.host}:${accept.port})` : "off"}`);
  note(lines.join("\n"), "Explore Anything");
}
