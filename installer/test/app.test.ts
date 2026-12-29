import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assetName, downloadApp } from "../src/app.ts";
import { scratch } from "../../test/scratch.ts";

const mac = process.platform === "darwin";

describe.runIf(mac)("downloading the app", () => {
  const work = scratch("release");
  let server: ReturnType<typeof createServer>;
  let home: string | undefined;

  beforeAll(async () => {
    // A stand-in release: a minimal .app zipped the way releases are.
    const bundle = join(work, "src", "Explore Anything.app", "Contents");
    mkdirSync(bundle, { recursive: true });
    writeFileSync(join(bundle, "Info.plist"), "<plist/>");
    execFileSync("ditto", ["-c", "-k", "--keepParent", join(work, "src", "Explore Anything.app"), join(work, assetName())]);
    server = createServer((req, res) => {
      const file = join(work, (req.url ?? "").split("/").pop() ?? "");
      if (!req.url?.includes("/releases/") || !existsSync(file)) return void res.writeHead(404).end();
      res.writeHead(200).end(readFileSync(file));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as { port: number };
    process.env.EXPLORE_RELEASE_BASE = `http://127.0.0.1:${port}/releases/v{version}`;
    home = process.env.HOME;
    process.env.HOME = scratch("home");
  });

  afterAll(() => {
    server.close();
    delete process.env.EXPLORE_RELEASE_BASE;
    process.env.HOME = home;
  });

  it("installs the app for this machine into ~/Applications", async () => {
    const installed = await downloadApp();
    expect(installed).toBe(join(process.env.HOME!, "Applications", "Explore Anything.app"));
    expect(existsSync(join(installed, "Contents", "Info.plist"))).toBe(true);
  });

  it("explains a missing release clearly", async () => {
    process.env.EXPLORE_RELEASE_BASE = process.env.EXPLORE_RELEASE_BASE!.replace("/releases/", "/nothing-here/");
    await expect(downloadApp()).rejects.toThrow(/Couldn't download the Explore Anything app \(404/);
  });
});
