import { Failure } from "../src/index.ts";

/** The issues a call fails with, joined, so tests can match on what the AI would read. */
export function issues(f: () => unknown): string {
  try {
    f();
  } catch (e) {
    if (e instanceof Failure) return [e.message, ...(e.issues ?? [])].join("\n");
    throw e;
  }
  throw new Error("Expected a failure, but it worked.");
}
