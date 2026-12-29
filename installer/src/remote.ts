import { removeLoginJob } from "./background.ts";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { dirname } from "node:path";
import { acceptFile, connectFile } from "@explore/server/remote";

/**
 * Remote access, kept apart from the rest of setup. Two files under ~/.explore-anything/remote/:
 *  - accept.json, on the computer with the Explore Anything app: it also takes agents on other computers
 *    (app/src-tauri/src/remote.rs reads it).
 *  - connect.json, on the computer with the agents: their lessons open in that app
 *    (server/src/remote.ts reads it).
 */
export interface Accept {
  host: string;
  port: number;
  token: string;
  peers?: { host:string; key?:string; draftKey:string }[];
}

export const DEFAULT_PORT = 7439;

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return undefined;
  }
}

async function writePrivate(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
}

export const readAccept = () => readJson<Accept>(acceptFile());

/** Turns remote access on, keeping the token if it was on before so connected agents keep working. */
export async function turnOn(opts: { host?: string; port?: number }): Promise<Accept> {
  const before = await readAccept();
  const accept: Accept = {
    ...(before?.peers ? { peers:before.peers } : {}),
    host: opts.host ?? before?.host ?? tailscaleAddress() ?? "0.0.0.0",
    port: opts.port ?? before?.port ?? DEFAULT_PORT,
    token: before?.token ?? randomBytes(24).toString("hex"),
  };
  await writePrivate(acceptFile(), accept);
  return accept;
}

export async function rememberPeer(peer: NonNullable<Accept["peers"]>[number]) {
  const accept = await readAccept();
  if (!accept) throw Error("Remote access is off.");
  const peers = (accept.peers ?? []).filter(p=>p.host!==peer.host);
  await writePrivate(acceptFile(),{...accept,peers:[...peers,peer]});
}

export async function turnOff() {
  await rm(acceptFile(), { force: true });
  await removeLoginJob();
}

/** Addresses another computer could reach this one at: the listening host, or every network's if it listens on all. */
export function reachableAt(accept: Accept): string[] {
  if (accept.host !== "0.0.0.0") return [accept.host];
  return Object.values(networkInterfaces())
    .flat()
    .flatMap((i) => (i && i.family === "IPv4" && !i.internal ? [i.address] : []));
}

export const connectUrl = (host: string, accept: Accept) => `ws://${host}:${accept.port}/?token=${accept.token}`;

/** This computer's Tailscale address (100.64.0.0/10), if it's on a tailnet. */
export function tailscaleAddress(): string | undefined {
  for (const i of Object.values(networkInterfaces()).flat()) {
    if (!i || i.family !== "IPv4" || i.internal) continue;
    const [a, b] = i.address.split(".").map(Number) as [number, number];
    if (a === 100 && b >= 64 && b <= 127) return i.address;
  }
  return undefined;
}

export function checkConnectUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`"${url}" isn't an address. Copy the whole command \`npx explore-anything remote\` prints on the computer with Explore Anything.`);
  }
  if (!/^wss?:$/.test(parsed.protocol) || !parsed.searchParams.get("token")) {
    throw new Error("That address is missing its ws:// or its token. Copy the whole command `npx explore-anything remote` prints on the computer with Explore Anything.");
  }
  return url;
}

export const writeConnect = (url: string) => writePrivate(connectFile(), { url });
export const removeConnect = () => rm(connectFile(), { force: true });
export const readConnect = () => readJson<{ url: string }>(connectFile());

/** host:port only: the token stays out of logs and records. */
export const hostOf = (url: string) => new URL(url).host;
