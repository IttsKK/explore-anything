import { findLessons, progressOf, recentOnTopic, summarizeAll } from "@explore/engine";
import type { LessonSummary } from "@explore/protocol";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ToolContext } from "./context.ts";
import { fail, ok } from "./result.ts";

/** Every saved lesson, from the app (so it works with an app on another computer too). */
export async function listLessons(ctx: ToolContext): Promise<LessonSummary[] | undefined> {
  const response = await ctx.bridge.send({ op: "list_lessons" });
  if (!response.ok) return undefined;
  const documents = (response.result as { documents?: unknown })?.documents;
  return Array.isArray(documents) ? summarizeAll(documents) : undefined;
}

const day = (iso: string) => iso.slice(0, 10);

/** One lesson as the agent sees it: enough to pick it and reopen it. */
export const lessonLine = (l: LessonSummary) => ({
  workspace: l.id,
  title: l.title,
  ...(l.topic ? { topic: l.topic } : {}),
  progress: progressOf(l),
  ...(l.chapters.length > 1 ? { chapters: l.chapters } : {}),
  lastOpened: day(l.lastActive ?? l.updatedAt),
});

/**
 * A new lesson on a subject the learner already has a recent lesson on: the
 * agent hears about it, in case they asked to go on with it. What they ask for now still decides.
 */
export async function recentNotice(ctx: ToolContext, lesson: { id: string; title: string; topic?: string }): Promise<string | undefined> {
  const all = await listLessons(ctx).catch(() => undefined);
  const recent = all && recentOnTopic(all, lesson);
  if (!recent) return undefined;
  return `The learner has a recent lesson on this: "${recent.title}" (workspace "${recent.id}", ${progressOf(recent).toLowerCase()}, last opened ${day(recent.lastActive ?? recent.updatedAt)}). Only if they asked to go back to it or go on with it: open_lesson with workspace: "${recent.id}", then add_chapter there. Otherwise carry on with this one, as you planned it: that one was made for an earlier question and may not fit this one.`;
}

export function registerLessonTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    "find_lessons",
    {
      title: "Find saved lessons",
      description:
        "Finds the learner's saved lessons by subject, with how far they got. Use it when they ask to go back to, continue or review an earlier lesson. Reopen one with open_lesson and its workspace id; to go further in it, add_chapter there.",
      inputSchema: {
        query: z.string().max(100).optional().describe("Words to look for in titles, topics and steps, e.g. 'elasticity'. Leave out to list the most recent"),
      },
    },
    async ({ query }) => {
      const all = await listLessons(ctx);
      if (!all) return fail("Couldn't read saved lessons from the Explore Anything app.");
      const found = findLessons(all, query ?? "");
      if (!found.length) return ok(query ? `No saved lesson matches "${query}".` : "No saved lessons yet.");
      return ok({ lessons: found.map(lessonLine) });
    },
  );
}
