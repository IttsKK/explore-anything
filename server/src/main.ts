import { DraftBridge, fetchDraft } from "./drafts.ts";
import { installRecipe } from "./install-recipe.ts";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { WsBridge } from "./bridge.ts";
import { openBrowser } from "./browser/open.ts";
import { startHost } from "./browser/host.ts";
import { readRuntime, readSettings } from "./files.ts";
import { paths } from "./paths.ts";
import { remoteApp } from "./remote.ts";
import { withConcept } from "./concept.ts";
import { builtInKits } from "./kits.ts";
import { createExploreServer, VERSION } from "./server.ts";

// Earlier versions added a Claude Code prompt hook that runs `server.mjs hook`. Until setup
// clears it, it does nothing, quickly (rather than starting a server that waits on stdin).
if (process.argv[2] === "hook") process.exit(0);

if (process.argv[2] === "install-recipe") {
  const source = process.argv[3];
  if (!source) throw new Error("Usage: server.mjs install-recipe <directory>");
  console.log("Installed", installRecipe(source, builtInKits));
  process.exit(0);
}

if (process.argv[2] === "fetch-draft") {
  try { fetchDraft(process.argv[3] ?? "", builtInKits); }
  catch { console.error("Could not import the paired lesson."); process.exit(1); }
  process.exit(0);
}

// Lessons in the learner's browser, where the desktop app isn't installed (launch.ts starts this).
if (process.argv[2] === "browser") {
  // Two agents starting at once start one each: whoever is second leaves it to the first.
  if (await readRuntime()) process.exit(0);
  const { origin, key, close } = await startHost({ ui: paths.servedUi(), version: VERSION, open: openBrowser, onidle: () => process.exit(0) });
  if (process.argv[3] === "home") openBrowser(`${origin}/home?key=${key}`);
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => void close().then(() => process.exit(0)));
  await new Promise(() => {});
}

// Lessons open in the app on this computer, or on another one (remote.ts).
const url = await remoteApp();
const address = url ? new URL(url) : undefined;
const draftKey = address?.searchParams.get("draftKey");
address?.searchParams.delete("draftKey");
const live = new WsBridge(address ? { url:address.href } : {});
const bridge = draftKey && /^[a-f0-9]{48}$/.test(draftKey) ? new DraftBridge(live,draftKey,builtInKits) : live;
const server = createExploreServer({ kits: withConcept(builtInKits), bridge, settings: await readSettings() });
await server.connect(new StdioServerTransport());

const shutdown = () => {
  bridge.close();
  process.exit(0);
};
process.stdin.on("close", shutdown);
process.on("SIGTERM", shutdown);
