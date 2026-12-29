import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { paths } from "./paths.ts";

/**
 * Per-process state: one MCP server serves one agent session. The last opened
 * workspace is also kept on disk, because agents restart their MCP servers
 * (resumed conversations, reloads) and the learner's workspace should survive that.
 */
export class Session {
  readonly id = randomUUID().slice(0, 8);
  private workspace: string | undefined;
  /** Explainers opened here: their picture is wider than a lesson's. */
  readonly explainers = new Set<string>();
  /** Components made for a named thing that this agent has been told about, so open_lesson only says it once. */
  readonly pointed = new Set<string>();

  /** What each lesson opened here set out to say, to check its pictures against. */
  readonly notes = new Map<string, { facts: string[]; objections: string[]; play: string[] }>();

  get current(): string | undefined {
    return this.workspace ?? readLast();
  }

  set current(id: string | undefined) {
    this.workspace = id;
    if (id) writeLast(id);
  }

  resolve(workspace: string | undefined): string {
    const id = workspace ?? this.current;
    if (!id) throw new Error("No lesson is open yet. Call open_lesson first.");
    return id;
  }
}

function readLast(): string | undefined {
  try {
    return readFileSync(paths.last(), "utf8").trim() || undefined;
  } catch {
    return undefined;
  }
}

function writeLast(id: string): void {
  try {
    mkdirSync(dirname(paths.last()), { recursive: true });
    writeFileSync(paths.last(), id);
  } catch {
    // Not fatal: the session still remembers it in memory.
  }
}
