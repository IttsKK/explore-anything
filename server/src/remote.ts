import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { paths } from "./paths.ts";

/**
 * Agents on this computer, lessons on another: `npx explore-anything setup --connect <url>` writes
 * ~/.explore-anything/remote/connect.json, and the server then talks to the Explore Anything app at that address
 * instead of launching one here. The other computer turns this on with `npx explore-anything remote on`.
 */
export interface Connect {
  /** ws://host:port/?token=… */
  url: string;
}

export const connectFile = () => join(paths.remote(), "connect.json");
export const acceptFile = () => join(paths.remote(), "accept.json");

/** The app this computer's agents use, if it's on another computer. */
export async function remoteApp(): Promise<string | undefined> {
  try {
    const { url } = JSON.parse(await readFile(connectFile(), "utf8")) as Partial<Connect>;
    return typeof url === "string" && /^wss?:\/\/.+[?&]token=./.test(url) ? url : undefined;
  } catch {
    return undefined;
  }
}
