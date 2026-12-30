import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { arch, homedir, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { project } from "@explore/protocol";
import { paths } from "@explore/server/paths";
import { VERSION } from "./version.ts";

/**
 * Where release builds are downloaded from: one zip per platform, attached to
 * the release for this installer's version, once there's a signed app;
 * EXPLORE_RELEASE_BASE overrides it (e.g. for testing a local server).
 */
export const RELEASE_BASE: string | undefined = project.published && project.macApp ? `${project.github}/releases/download/v{version}` : undefined;

/** The asset name for this machine, e.g. "Explore-Anything-macos-arm64.zip". */
export function assetName(): string {
  if (process.platform !== "darwin") throw new Error("The Explore Anything app is only available for macOS so far.");
  return `Explore-Anything-macos-${arch() === "arm64" ? "arm64" : "x64"}.zip`;
}

/** Whether there's a desktop app to install here. Everywhere else, lessons open in the browser. */
export const hasApp = (): boolean => process.platform === "darwin" && !!(process.env.EXPLORE_RELEASE_BASE ?? RELEASE_BASE);

export type AppSource = { kind: "local"; path: string } | { kind: "release" };

/** The folder the app is installed into: ~/Applications on macOS, ~/.explore-anything/app elsewhere. */
export function appDestination(source: string): string {
  if (process.platform === "darwin" && source.endsWith(".app")) return join(homedir(), "Applications", "Explore Anything.app");
  return join(paths.home(), "app", basename(source));
}

/** Copies a locally built app into place and returns its installed path. */
export async function installLocalApp(source: string): Promise<string> {
  const from = resolve(source);
  if (!existsSync(from)) throw new Error(`No app at ${from}`);
  const to = appDestination(from);
  await mkdir(join(to, ".."), { recursive: true });
  await rm(to, { recursive: true, force: true });
  await cp(from, to, { recursive: true, verbatimSymlinks: true });
  return to;
}

/** Downloads the app for this machine and installs it, returning its installed path. */
export async function downloadApp(): Promise<string> {
  const base = process.env.EXPLORE_RELEASE_BASE ?? RELEASE_BASE;
  if (!base) throw new Error("The Explore Anything app isn't out yet. For a local build, run setup with --app <path to Explore Anything.app>.");
  const url = `${base.replace("{version}", VERSION).replace(/\/$/, "")}/${assetName()}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't download the Explore Anything app (${response.status} from ${url}).`);

  const work = await mkdtemp(join(tmpdir(), "exa-app-"));
  try {
    const zip = join(work, "app.zip");
    await writeFile(zip, Buffer.from(await response.arrayBuffer()));
    // ditto keeps the bundle's code signature and extended attributes intact.
    execFileSync("ditto", ["-x", "-k", zip, work]);
    const app = (await readdir(work)).find((f) => f.endsWith(".app"));
    if (!app) throw new Error("The downloaded archive didn't contain the app.");
    return await installLocalApp(join(work, app));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function uninstallApp(appPath: string | undefined): Promise<void> {
  if (appPath && existsSync(appPath)) await rm(appPath, { recursive: true, force: true });
}
