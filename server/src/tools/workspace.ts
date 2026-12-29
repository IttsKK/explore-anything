import { subjectCaution } from "../patterns.ts";
import { componentEntries, madeFor } from "../discovery.ts";
import { teaching, reminder } from "./teaching.ts";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ToolContext } from "./context.ts";
import { explainerGuide, teachingGuide } from "../guide.ts";
import { recentNotice } from "./lessons.ts";
import { fail, fromResponse } from "./result.ts";
import { FROM_SOMEONE, isLink, saveShared } from "./share.ts";

export function registerWorkspaceTools(server: McpServer, ctx: ToolContext): void {
  const parts = componentEntries(ctx.kits);
  server.registerTool(
    "open_lesson",
    {
      title: "Open a lesson",
      description: openDescription(),
      inputSchema: {
        teaching,
        answer: z.string().trim().min(20).max(1400).optional().describe("Needed for a new lesson. The answer, said to someone who has never heard of it, in 2 to 6 short sentences: what happens, and why each thing leads to the next. The first picture shows this. Then the two \"but why?\" questions it leaves them with, each with its answer: later pictures show those"),
        facts: z.array(z.string().trim().min(3).max(200)).min(1).max(10).optional().describe("Needed for a new lesson. The claims and numbers you'll show or say that could be wrong. Before sending, try to prove each one false; look up any you aren't sure of, and drop what you can't stand behind. Mark simplifications"),
        objections: z.array(z.string().trim().min(3).max(200)).min(1).max(5).optional().describe("Needed for a new lesson. What someone who knows this subject would say is wrong or missing in the simple version: where it isn't so, what a newer or commoner version does, a real number or name that differs, what the model leaves out. Get each right in the picture, or admit it in simplified"),
        play: z.array(z.string().trim().min(15).max(260)).min(1).max(16).optional().describe("Needed for a new lesson. One line a step, in order: what they do with their hands, what they'd expect, what happens instead. 'Press a thick glove on the screen; expects a touch; nothing'. 'Watch' or 'move the slider' needs a better idea"),
        title: z.string().min(1).max(60).optional().describe("Short title shown in the window, e.g. 'Supply and demand'"),
        plan: z.array(z.string().min(1).max(60)).min(1).max(12).optional().describe("For an explainer: the title of each picture, usually three or four: the answer, the why behind it, then what they'd ask next. For a lesson, send chapters"),
        chapters: z.array(z.object({
          title: z.string().min(1).max(60).describe("What this chapter settles, e.g. 'Does day trading work?'"),
          steps: z.array(z.string().min(1).max(60)).min(1).max(8).describe("Step titles in order, usually 2 to 4: what the learner discovers at each"),
        })).min(1).max(6).optional().describe("For a lesson: one chapter for each thing they asked, and one before it for groundwork that takes more than a step to build. One question that needs no groundwork is one chapter. 'How does X work, and does Y pay off?' is two: X from nothing, then Y. Each starts small, ends with its question answered, and is a place to stop"),
        workspace: z.string().optional().describe("Reopen this saved lesson instead of starting a new one. Also takes a link someone shared, to open that lesson as the learner's own"),
        topic: z.string().min(1).max(40).optional().describe("The subject it belongs to, a few words, e.g. 'Supply and demand'. Use the same topic for lessons on the same subject; the learner's lessons are grouped by it"),
        form: z.enum(["explainer", "lesson"]).optional().describe("explainer: they asked a question. A big picture that answers it, then one or two that go further, each a tab with a caption, no quiz. lesson (default): they want to learn or practise it, or it rests on ideas to build up first, in steps with tasks"),
      },
    },
    async ({ title, plan, chapters, workspace, form, topic, answer, facts, objections, play, teaching: brief }) => {
      const figures = form === "explainer";
      if (!workspace && (!title || !(plan || chapters))) return fromResponse({ ok: false, error: { code: "invalid", message: "A new lesson needs a title and its chapters (each with step titles); an explainer needs a title and a plan." } });
      if (!workspace && (!answer || !facts || !objections || !play)) return fail("Work out the explanation first: send answer (the answer itself in plain words, each thing leading to the next), facts (the claims that could be wrong, each checked) and objections (what someone who knows the subject would say is wrong or missing in the simple version) and play (for each picture or step: what they do, what they'd expect, what happens instead).");
      // Said once, before anything is planned round a picture that would only be a copy of this one.
      const made = workspace ? [] : madeFor(parts, title, topic).filter((m) => !ctx.session.pointed.has(m.id));
      for (const m of made) ctx.session.pointed.add(m.id);
      if (made.length) return fail(`Not opened yet. Explore Anything already has ${made.map((m) => m.id).join(" and ")} for this, which does more than a scene you'd write, and may need a much shorter plan. Read list_kits({kinds:${JSON.stringify(made.map((m) => m.id))}}), then open_lesson again.`);
      const shared = !!workspace && isLink(workspace);
      if (shared) {
        try {
          workspace = await saveShared(ctx, workspace!);
        } catch (e) {
          return fail((e as Error).message);
        }
      }
      const response = await ctx.bridge.send({ op: "open_workspace", session: ctx.session.id, ...(brief?.practice && !figures && !workspace ? { practice: true } : {}), ...(title ? { title } : {}), ...(chapters && !figures ? { chapters } : plan || chapters ? { plan: plan ?? chapters!.flatMap((c) => c.steps) } : {}), ...(workspace ? { workspace } : {}), ...(figures ? { figures } : {}), ...(topic ? { topic } : {}) });
      if (response.ok) ctx.session.current = workspaceIdOf(response.result) ?? ctx.session.current;
      const result = fromResponse(response);
      if (shared && response.ok) result.content.push({ type: "text", text: FROM_SOMEONE });
      const id = response.ok ? workspaceIdOf(response.result) : undefined;
      // A recent lesson on the same subject comes first, so the agent can continue there instead.
      if (id && (figures || (response.ok && (response.result as { figures?: boolean })?.figures))) ctx.session.explainers.add(id);
      if (id && facts) ctx.session.notes.set(id, { facts, objections: objections ?? [], play: play ?? [] });
      const offline = response.ok && (response.result as {offline?:boolean})?.offline;
      const notice = !offline && response.ok && !workspace && !figures && id && title ? await recentNotice(ctx, { id, title, ...(topic ? { topic } : {}) }) : undefined;
      if (notice) result.content.push({ type: "text", text: notice });
      // A new lesson comes with the guide, so it's read before step 1 is written.
      if (response.ok && !workspace) result.content.push({ type: "text", text: figures ? explainerGuide() : teachingGuide() });
      if (response.ok && !workspace && !figures && brief) result.content.push({type:"text", text: reminder(brief)});
      const caution = subjectCaution([title,topic,...(plan ?? []), ...(chapters ?? []).flatMap((c) => [c.title, ...c.steps])].join(" "));
      if (response.ok && !workspace && !figures && caution) result.content.push({ type: "text", text: caution });
      if (offline) result.content.push({type:"text",text:"Offline lesson. Finish all steps before replying. Use the Open in Explore Anything link returned by the last write_step instead of saying the window is open."});
      return result;
    },
  );
}

function workspaceIdOf(result: unknown): string | undefined {
  if (!result || typeof result !== "object") return undefined;
  const r = result as { workspace?: unknown };
  return typeof r.workspace === "string" ? r.workspace : undefined;
}

/**
 * Agents differ in whether they show the model the server's instructions, so this
 * description stands on its own: what Explore Anything is for and when to reach for it.
 */
function openDescription(): string {
  return `Opens a lesson window beside this conversation, with a live picture the learner plays with: an explainer for a question, or a lesson in chapters of a few short steps they watch, try or answer. Use it whenever seeing and doing would make an idea click, including how a specific product or the learner's own system works; if you look facts up first, open it with what you found. Reach for it proactively, at the start of your reply.

Work out the answer and check its facts first; then a title and the chapters with their step titles (an explainer: a plan). Search list_kits with the learner’s question before choosing a visual. The window shows the plan straight away; then write each step, in order, with write_step, following the teaching guide this returns. The learner can start step 1 while you write the rest. Returns the workspace id and step ids (s1, s2, ...).

A substantially different topic gets a new lesson. To go deeper on the same one, use add_chapter or add_steps instead. To go back to an earlier lesson, find_lessons, then open_lesson with its workspace.

form: "explainer" answers a question one picture can settle for someone new to it, then goes further in one or two more, each a tab with a caption and no quiz. form: "lesson" is for learning or practising something, and for any "how does it work" that rests on ideas they'd need first or asks two things: steps with tasks, from the basics up, a chapter for each thing they asked. The learner can go from one to the other.`;
}
