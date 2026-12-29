import { parseArgs } from "node:util";

export interface Options {
  command: "setup" | "remove" | "status" | "remote" | "mcp" | "help";
  /** remote: on | off (nothing shows where it stands). */
  sub?: string;
  /** setup: use the Explore Anything app on another computer at this address, instead of installing it here. */
  connect?: string;
  /** remote on: where to listen. */
  host?: string;
  port?: number;
  yes: boolean;
  dryRun: boolean;
  purge: boolean;
  hermes?: string;
  openclaw?: string;
  only?: string;
  exclude?: string;
  app?: string;
  /** setup: open lessons in the browser, with no desktop app. */
  browser: boolean;
}

export function parse(argv: string[]): Options {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      yes: { type: "boolean", short: "y", default: false },
      "dry-run": { type: "boolean", default: false },
      purge: { type: "boolean", default: false },
      hermes: { type: "string" },
      openclaw: { type: "string" },
      only: { type: "string" },
      exclude: { type: "string" },
      app: { type: "string" },
      browser: { type: "boolean", default: false },
      connect: { type: "string" },
      host: { type: "string" },
      port: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const command = values.help ? "help" : (positionals[0] ?? "setup");
  if (!["setup", "remove", "status", "remote", "mcp", "help"].includes(command)) throw new Error(`Unknown command "${command}". Try: setup, status, remote, remove.`);
  const sub = command === "remote" ? positionals[1] : undefined;
  if (sub && !["on", "off"].includes(sub)) throw new Error(`Unknown option "${sub}". Try: npx explore-anything remote on, or remote off.`);
  if (values.hermes !== undefined || values.openclaw !== undefined) {
    if (command !== "setup" || values.connect || values.only || values.exclude || !!values.hermes === !!values.openclaw)
      throw Error("Use setup with one of --hermes <host> or --openclaw <host> alone.");
  }
  const port = values.port === undefined ? undefined : Number(values.port);
  if (port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) throw new Error(`--port needs a port number, like 7439.`);
  return {
    command: command as Options["command"],
    yes: values.yes,
    dryRun: values["dry-run"],
    purge: values.purge,
    browser: values.browser,
    ...(values.hermes ? {hermes:values.hermes} : {}),
    ...(values.openclaw ? {openclaw:values.openclaw} : {}),
    ...(values.only ? { only: values.only } : {}),
    ...(values.exclude ? { exclude: values.exclude } : {}),
    ...(values.app ? { app: values.app } : {}),
    ...(sub ? { sub } : {}),
    ...(values.connect ? { connect: values.connect } : {}),
    ...(values.host ? { host: values.host } : {}),
    ...(port ? { port } : {}),
  };
}

export const HELP = `Explore Anything: ask your AI how anything works, then try it yourself.

Usage: npx explore-anything <command>

  setup                    Connect it to every AI agent on this machine (what runs with no command)
  status                   Show what's installed
  remove                   Undo setup (--purge also deletes ~/.explore-anything)
  mcp                      Run the MCP server itself, for an agent set up by hand

Agents on another computer (a Hermes or OpenClaw box)
  setup --hermes <host>    Pair Hermes over Tailscale and SSH
  setup --openclaw <host>  Pair OpenClaw over Tailscale and SSH
  remote on                On the computer with the app: let them open lessons here;
                           prints the command to run on the other computer
  remote off               Stop that (agents connected before are cut off)
  setup --connect <address>
                           On the other computer: connect its agents to that app

Options
  -y, --yes                Don't ask; use every detected agent
  --only <ids>             Only these agents (comma-separated), e.g. claude-code,codex
  --exclude <ids>          Every detected agent except these
  --browser                Open lessons in your browser, without the Mac app
  --app <path>             Install a locally built Explore Anything.app instead of downloading
  --host <ip>, --port <n>  remote on: where to listen (default: your Tailscale
                           address if you have one, else every network; port 7439)
  --dry-run                Show what would happen without changing anything
`;
