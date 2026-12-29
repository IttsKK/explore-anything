import { pathToFileURL } from "node:url";
import { log } from "@clack/prompts";
import { assets } from "./assets.ts";
import { HELP, parse } from "./args.ts";
import { remove } from "./commands/remove.ts";
import { remote } from "./commands/remote.ts";
import { setup } from "./commands/setup.ts";
import { status } from "./commands/status.ts";

try {
  const opts = parse(process.argv.slice(2));
  // Nothing else may be printed: the agent is listening on stdout.
  if (opts.command === "mcp") await runServer();
  else if (opts.command === "help") process.stdout.write(HELP);
  else if (opts.command === "status") await status();
  else if (opts.command === "remove") await remove(opts);
  else if (opts.command === "remote") await remote(opts);
  else await setup(opts);
} catch (e) {
  log.error((e as Error).message);
  process.exitCode = 1;
}

async function runServer(): Promise<void> {
  process.argv.splice(2);
  await import(pathToFileURL(assets.server()).href);
}
