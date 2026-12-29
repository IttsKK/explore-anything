import { describe, expect, it } from "vitest";
import { finishText, remoteLabel } from "../src/commands/setup.ts";

describe("remote picker labels", () => {
  it("names the agent and adds the host only when an agent has several remotes", () => {
    const h = { agent: "hermes", host: "a" } as const;
    const h2 = { agent: "hermes", host: "b" } as const;
    const o = { agent: "openclaw", host: "c" } as const;
    expect(remoteLabel(h, [h, o])).toBe("Hermes (remote)");
    expect(remoteLabel(o, [h, o])).toBe("OpenClaw (remote)");
    expect(remoteLabel(h, [h, h2, o])).toBe("Hermes (remote · a)");
    expect(remoteLabel(o, [h, h2, o])).toBe("OpenClaw (remote)");
  });
});

describe("finishText", () => {
  const hermes = { agent: "hermes", host: "box" } as const;
  const openclaw = { agent: "openclaw", host: "claw" } as const;
  it("local only: restart, no slash commands", () => {
    expect(finishText(["Claude Code"], [], undefined, true)).toBe("Restart Claude Code. Then ask it something, like \"How does lock picking work?\"");
  });
  it("local + Hermes: restart, one restart line", () => {
    const text = finishText(["Claude Code"], [hermes], undefined);
    expect(text).toBe("Explore Anything is installed. Restart Claude Code and Hermes. Then ask it something, like \"How does lock picking work?\"");
    expect(text).not.toContain("/reload-mcp");
  });
  it("names OpenClaw and the app host", () => {
    expect(finishText([], [openclaw], undefined)).toContain("Restart the OpenClaw gateway.");
    expect(finishText(["Codex"], [], "mac")).toContain("Lessons open on mac.");
  });
});

it("runs once at login with the installed app path as one argument", async () => {
  const { loginJob } = await import("../src/background.ts");
  const { args, plist } = loginJob("/Users/A & B/Explore Anything.app");
  expect(args).toEqual(["-g", "-a", "/Users/A & B/Explore Anything.app", "--args", "--background"]);
  expect(plist).toContain("<string>/Users/A &amp; B/Explore Anything.app/Contents/MacOS/explore-anything</string>");
  expect(plist).not.toContain("/usr/bin/open");
  expect(plist).toContain("dev.exploreanything.app");
  expect(plist).not.toContain("KeepAlive");
  if (process.platform === "darwin") {
    const { execFileSync } = await import("node:child_process");
    execFileSync("/usr/bin/plutil", ["-lint", "-"], {input:plist});
  }
});
