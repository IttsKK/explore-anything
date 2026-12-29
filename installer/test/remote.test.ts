import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "../src/args.ts";
import { checkConnectUrl, connectUrl, hostOf, readAccept, turnOff, turnOn } from "../src/remote.ts";

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "exa-remote-"));
  process.env.EXPLORE_HOME = home;
});
afterEach(() => {
  delete process.env.EXPLORE_HOME;
  rmSync(home, { recursive: true, force: true });
});

describe("remote access", () => {
  it("parses remote on/off, --host, --port and setup --connect", () => {
    expect(parse(["remote"])).toMatchObject({ command: "remote" });
    expect(parse(["remote", "on", "--host", "100.64.0.9", "--port", "7500"])).toMatchObject({ command: "remote", sub: "on", host: "100.64.0.9", port: 7500 });
    expect(parse(["remote", "off"])).toMatchObject({ sub: "off" });
    expect(() => parse(["remote", "maybe"])).toThrow(/remote on/);
    expect(() => parse(["remote", "on", "--port", "http"])).toThrow(/port number/);
    expect(parse(["--connect", "ws://h:1/?token=t"])).toMatchObject({ command: "setup", connect: "ws://h:1/?token=t" });
  });

  it("turns on with a long private token, keeps it when turned on again, and drops it when off", async () => {
    const first = await turnOn({ host: "127.0.0.1" });
    expect(first.token.length).toBeGreaterThanOrEqual(32);
    expect(first.port).toBe(7439);
    const file = join(home, "remote", "accept.json");
    expect(statSync(file).mode & 0o077).toBe(0);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(first);
    const again = await turnOn({ port: 7500 });
    expect(again).toEqual({ ...first, port: 7500 });
    await turnOff();
    expect(await readAccept()).toBeUndefined();
    expect((await turnOn({ host: "127.0.0.1" })).token).not.toBe(first.token);
  });

  it("checks the address another computer was given, and never shows its token", () => {
    const url = connectUrl("100.64.0.9", { host: "0.0.0.0", port: 7439, token: "abc" });
    expect(checkConnectUrl(url)).toBe(url);
    expect(hostOf(url)).toBe("100.64.0.9:7439");
    expect(() => checkConnectUrl("100.64.0.9:7439")).toThrow(/isn't an address|missing/);
    expect(() => checkConnectUrl("ws://100.64.0.9:7439/")).toThrow(/token/);
  });
});
