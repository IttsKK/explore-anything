import { randomBytes } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { assets } from "./assets.ts";
import { rememberPeer, connectUrl, readAccept, tailscaleAddress, turnOff, turnOn } from "./remote.ts";

export type Box = { agent: "hermes" | "openclaw"; host: string; key?: string };
const valid = (host: unknown): host is string => typeof host === "string" && /^(?:[\w][\w.-]*@)?[\w][\w.-]*$/.test(host);
function config(path: string) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return undefined; }
}

// Only read saved SSH destinations. Never probe machines during discovery.
export function discoverBoxes(home = homedir()): Box[] {
  const boxes: Box[] = [];
  const connections = config(join(home, ".hermes/gateway-connections.json"))?.connections;
  if (Array.isArray(connections)) for (const c of connections) {
    if (c?.kind !== "ssh" || !valid(c.host)) continue;
    const host = c.user ? c.user + "@" + c.host : c.host;
    if (valid(host) && !boxes.some(b => b.host === host))
      boxes.push({ agent:"hermes", host, ...(typeof c.keyPath === "string" && c.keyPath ? {key:c.keyPath} : {}) });
  }
  const remote = config(join(home, ".openclaw/openclaw.json"))?.gateway?.remote;
  if (valid(remote?.sshTarget)) boxes.push({agent:"openclaw",host:remote.sshTarget,
    ...(typeof remote.sshIdentity === "string" && remote.sshIdentity ? {key:remote.sshIdentity} : {})});
  return boxes;
}

export function resolveBox(agent: Box["agent"], host: string, saved: Box[]): Box {
  if (!valid(host)) throw Error("Expected an SSH host or user@host.");
  const matches = saved.filter(b => b.agent === agent && (b.host === host || b.host.split("@")[1] === host));
  if (matches.length > 1) throw Error("Multiple SSH users found. Specify user@host.");
  return matches[0] ?? {agent,host};
}

// Keep normal subprocess output private. SSH prompts still use the controlling terminal.
export function runSsh(args: string[], input?: Buffer, secret?: string, draftKey?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = execFile("ssh", args, { encoding:"utf8" }, (error, stdout, stderr) => {
      if (!error) return resolve();
      const output = stderr.trim() || stdout.trim() || "SSH exited with " + error.code;
      const safe = [secret,draftKey].reduce<string>((text,key) => key ? text.replaceAll(key,"[redacted]") : text, output);
      reject(new Error(safe.split("\n").slice(-6).join("\n").slice(-800)));
    });
    // A failed SSH connection can close stdin before the package finishes writing.
    child.stdin?.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "EPIPE") reject(error);
    });
    child.stdin?.end(input);
  });
}

/**
 * This package as npm ships it. The list comes from package.json, so a file setup starts
 * to need can't be left behind on the other computer.
 */
export function packageArchive(root: string): Buffer {
  const { files } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { files: string[] };
  return execFileSync("tar", ["-czf", "-", "package.json", ...files],
    {cwd:root, maxBuffer:64*1024*1024, env:{...process.env,COPYFILE_DISABLE:"1"}});
}

export async function installBox(box: Box) {
  const ip = tailscaleAddress();
  if (!ip) throw Error("Connect this computer to Tailscale first.");
  const before = await readAccept();
  if (before && before.host !== ip) throw Error("Existing Explore Anything listener uses another address. Check remote settings first.");
  const ssh = [...(box.key ? ["-i",box.key] : []), box.host];
  const path = 'set -eu; export PATH="$HOME/.local/bin:$PATH"; ';
  await runSsh([...ssh,path + `command -v ${box.agent} || { echo "Missing ${box.agent} on remote PATH" >&2; exit 1; }; npm -v
node -e 'const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 20)) throw Error("Node 22.20 or newer required")'`]);
  const archive = packageArchive(dirname(assets.skillSource()));
  // Send the private URL over stdin. Never interpolate it into shell commands.
  const remote = path + `
umask 077
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
cd "$d"
IFS= read -r url
tar -xzf -
node -e 'const p=require("./package.json"); delete p.devDependencies; require("fs").writeFileSync("package.json", JSON.stringify(p))'
npm install --no-update-notifier --loglevel=error --omit=dev --ignore-scripts --no-audit --no-fund
printf '%s' "$url" | node --input-type=module -e '
import { readFileSync } from "node:fs";
process.argv=[process.execPath,"cli","setup","--only","${box.agent}","--yes","--connect",readFileSync(0,"utf8")];
await import("./dist/cli.mjs");'
${box.agent === "hermes" ? "hermes mcp test explore-anything" : ""}`;
  const accept = before ?? await turnOn({host:ip});
  const draftKey = accept.peers?.find(p=>p.host===box.host)?.draftKey ?? randomBytes(24).toString("hex");
  const address = new URL(connectUrl(ip,accept));
  if (process.platform === "darwin") address.searchParams.set("draftKey",draftKey);
  try {
    await runSsh([...ssh,remote], Buffer.concat([Buffer.from(address.href+"\n"),archive]), accept.token, draftKey);
    if (process.platform === "darwin") await rememberPeer({host:box.host,...(box.key ? {key:box.key}:{}),draftKey});
  } catch (error) {
    if (!before) await turnOff();
    throw Error("Remote setup failed on " + box.host + ". " + (error as Error).message);
  }
}

type Peer = { DNSName?: string; TailscaleIPs?: string[] };

// Collapse aliases only in the picker. Explicit IP targets still use their saved SSH settings.
export function distinctBoxes(boxes: Box[], peers?: Peer[]): Box[] {
  if (boxes.length < 2) return boxes;
  if (!peers) {
    try {
      const status = execFileSync("tailscale", ["status", "--json"], {encoding:"utf8", timeout:1500, stdio:["ignore","pipe","ignore"]});
      peers = Object.values(JSON.parse(status).Peer);
    } catch { return boxes; }
  }
  const named = new Map<string, Box>();
  for (const box of boxes) named.set(box.host, box);
  return boxes.filter(box => {
    const at = box.host.lastIndexOf("@") + 1;
    const ip = box.host.slice(at);
    const peer = peers.find(p => p.TailscaleIPs?.includes(ip));
    const dns = peer?.DNSName?.replace(/\.$/, "");
    if (!dns) return true;
    return ![dns, dns.split(".")[0]].some(name => {
      const other = named.get(box.host.slice(0, at) + name);
      return other && other.agent === box.agent && other.key === box.key;
    });
  });
}
