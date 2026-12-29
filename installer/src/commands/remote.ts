import { log } from "@clack/prompts";
import type { Options } from "../args.ts";
import { connectUrl, reachableAt, readAccept, tailscaleAddress, turnOff, turnOn, type Accept } from "../remote.ts";

/**
 * `npx explore-anything remote [on|off]`, on the computer with the Explore Anything app: lets agents on other
 * computers (a Hermes or OpenClaw box) open lessons here. Prints the command to run there.
 */
export async function remote(opts: Options): Promise<void> {
  if (opts.sub === "off") {
    await turnOff();
    log.success("Remote access is off. Agents on other computers can't open lessons here any more.");
    return;
  }
  const accept = opts.sub === "on" ? await turnOn({ ...(opts.host ? { host: opts.host } : {}), ...(opts.port ? { port: opts.port } : {}) }) : await readAccept();
  if (!accept) {
    log.info("Remote access is off. Turn it on with `npx explore-anything remote on` to let agents on other computers open lessons here.");
    return;
  }
  if (opts.sub === "on") log.success(`Remote access is on: Explore Anything listens on ${accept.host}:${accept.port}.`);
  show(accept);
}

function show(accept: Accept): void {
  const hosts = reachableAt(accept);
  const commands = hosts.map((h) => `npx explore-anything setup --connect "${connectUrl(h, accept)}"`);
  log.step(hosts.length > 1 ? "On the computer with your agents, run the one for the network it shares with this one:" : "On the computer with your agents, run:");
  // Printed bare, one per line: a framed box would wrap the address mid-token and break copy and paste.
  process.stdout.write(`\n${commands.join("\n\n")}\n\n`);
  log.info("Keep Explore Anything open here (it runs in the background once started). The address holds a secret: anyone with it can open lessons on this computer.");
  if (accept.host === "0.0.0.0") {
    log.warn(
      tailscaleAddress()
        ? "Explore Anything listens on every network, so lessons travel unencrypted on any of them but Tailscale. `npx explore-anything remote on --host <your Tailscale address>` keeps it to Tailscale."
        : "Explore Anything listens on every network, and lessons travel unencrypted. Use it on a network you trust, or over a VPN like Tailscale.",
    );
  }
}
