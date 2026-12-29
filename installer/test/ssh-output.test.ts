import { expect, it, vi } from "vitest";
import { execFile } from "node:child_process";
import { runSsh } from "../src/ssh.ts";

vi.mock("node:child_process", async importOriginal => ({
  ...await importOriginal<typeof import("node:child_process")>(),
  execFile: vi.fn(),
}));

it("discards successful installer chatter and reports sanitized failures", async () => {
  const mock = vi.mocked(execFile);
  const run = (error: Error | null, stderr: string) => {
    mock.mockImplementationOnce((...args: unknown[]) => {
      const done = args.at(-1) as (error: Error | null, out: string, err: string) => void;
      done(error, "9 tools discovered", stderr);
      return {} as ReturnType<typeof execFile>;
    });
    return runSsh(["test"], undefined, "private-token");
  };
  await expect(run(null, "npm notice")).resolves.toBeUndefined();
  await expect(run(new Error("exit"), "Connection refused token=private-token")).rejects.toThrow("Connection refused token=[redacted]");
  await expect(run(new Error("exit"), "")).rejects.toThrow("9 tools discovered");
});
