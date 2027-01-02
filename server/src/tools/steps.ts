import { expandLive, Live, type LiveDrafts } from "../live-code.ts";
import { compose } from "../composition.ts";
import { subjectCaution } from "../patterns.ts";
import { teaching, reminder } from "./teaching.ts";
import { Scene, expandScene } from "../scene.ts";
import { StepInput } from "@explore/protocol";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ToolContext } from "./context.ts";
import { lookGuide } from "../guide.ts";
import { fail, fromResponse, withPicture } from "./result.ts";
import { workspaceField } from "./shapes.ts";

/** Some agents escape twice, and the learner would read "4\\u00d7". */
const unescaped = <T>(v: T): T =>
  (typeof v === "string" ? v.replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) : Array.isArray(v) ? v.map(unescaped) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "code" ? x : unescaped(x)])) : v) as T;

const WRITE = `Write steps in order, waiting for success. Teach in text. For anything that happens use live. For a new Counts, Plot, Market, Distribution or Flow, use visual with JSX from list_kits({component:"Plot"}) etc. Explore Anything handles layout, styling and live wiring. Or use recipe or scene:{kind,state,vary?,measure?}. Use one of these per new scene.
Later steps keep the picture. Keep controls by name. Swap a scene with replace="oldId" on the new root. Set values with changes:[{do:"set",values:{p:4}}], change parts with {do:"update",patches:[{id,state}]}. For edits send revise:true, text and changed fields only.
Optional task: exact goal {type:"goal",prompt,reach:{of,to,within}}, threshold goal {type:"goal",prompt,when:"gap >= 30"} or choice {type:"choice",prompt,options:[{label,correct,feedback}]}. Keep the answer hidden before asking. For full changes, playback, predict, estimates and examples request list_kits({authoring:true}).`;

export function registerStepTools(server: McpServer, ctx: ToolContext): void {
  const drafts: LiveDrafts = new Map();
  server.registerTool(
    "write_step",
    {
      title: "Write a lesson step",
      description: WRITE,
      inputSchema: {
        ...workspaceField,
        live: Live.optional().describe("code plus vary (inputs) and measure (outputs), or edits:[{old,new}] to fix it. See list_kits({component:\"Live\"})."),
        scene: Scene.optional(),
        recipe: z
          .string()
          .min(1)
          .max(60)
          .optional()
          .describe(
            "Apply once when introducing a scene. Supply your own text. Changes append and other fields override defaults. In later steps omit recipe and use set or update on existing IDs.",
          ),
        step: z.string().describe("Step id from the plan, e.g. 's1'"),
        ...StepInput.shape,
        visual: z.string().min(1).max(8000).optional().describe("Declarative JSX for one new scene. No scripts."),
        changes: z.array(z.record(z.string(), z.unknown())).max(16).optional(),
        task: z.record(z.string(), z.unknown()).optional(),
        beats: z.array(z.record(z.string(), z.unknown())).optional(),
      },
    },
    async ({ workspace, step, live, scene, recipe, visual, ...raw }) => {
      // Agents often say {do:"remove", id} for one component, as update does.
      if (raw.changes) raw.changes = raw.changes.map(({ id, ...c }) => (c.do === "remove" && !c.ids && id ? { ...c, ids: [id] } : id === undefined ? c : { id, ...c }));
      const parsed = StepInput.safeParse(unescaped(raw));
      if (!parsed.success)
        return fail(
          "Invalid step. See list_kits({authoring:true}).",
          parsed.error.issues.slice(0, 4).map((i) => i.path.join(".") + ": " + i.message),
        );
      const draft = parsed.data;
      let content: StepInput = draft;
      const notes: string[] = [];
      if (live) {
        if (visual || scene || recipe) return fail("Choose one of live, visual, scene, recipe.");
        try {
          const out = expandLive(live, draft, drafts, `${ctx.session.resolve(workspace)} ${live.id}`, step, ctx.session.explainers.has(ctx.session.resolve(workspace)));
          content = out.content;
          notes.push(...out.warnings);
        } catch (error) {
          if (error instanceof z.ZodError)
            return fail("Invalid live scene", error.issues.slice(0, 4).map((i) => i.path.join(".") + ": " + i.message));
          return fail(error instanceof Error ? error.message : "Invalid live scene");
        }
      }
      if (visual) {
        if (scene || recipe) return fail("Choose one of visual, scene, recipe.");
        try {
          content = compose(visual, draft);
        } catch (error) {
          return fail("Invalid visual. Request list_kits with component set to your root tag.", [
            String(error).slice(0, 500),
          ]);
        }
      }
      if (scene) {
        if (recipe || draft.revise) return fail("Use scene only for a new component, without recipe or revise.");
        try {
          content = expandScene(scene, draft);
        } catch (error) {
          if (error instanceof z.ZodError)
            return fail(
              "Invalid scene",
              error.issues.slice(0, 4).map((i) => i.path.join(".") + ": " + i.message),
            );
          return fail(error instanceof Error ? error.message : "Invalid scene");
        }
      }
      if (recipe && draft.revise) return fail("Omit recipe when revising. The existing scene stays in place.");
      if (recipe) {
        try {
          const base = ctx.recipes.load(recipe);
          content = StepInput.parse({
            ...base,
            ...draft,
            changes: [...(base.changes ?? []), ...(draft.changes ?? [])],
          });
        } catch {
          return fail("Could not expand the recipe. Check its ID, data and combined change count before retrying.");
        }
      }
      const id = ctx.session.resolve(workspace);
      const result = withPicture(
        await ctx.bridge.send({ op: "write_step", workspace: id, step, content }),
        ({ unwritten, claims }) => lookGuide(step, ctx.session.notes.get(id)?.facts, !unwritten?.length, claims, ctx.session.notes.get(id)?.objections, ctx.session.notes.get(id)?.play[Number(step.slice(1)) - 1]),
      );
      if (notes.length && !result.isError) result.content.push({ type: "text", text: notes.join("\n") });
      return result;
    },
  );

  server.registerTool(
    "add_steps",
    {
      title: "Add steps to the lesson",
      description:
        "Adds planned steps inside the current chapter, by default right after the step the learner is on: for a follow-up question mid-lesson, or covering something the learner struggled with. To keep going after they've finished, use add_chapter instead. Then write each with write_step; the window takes the learner to the first one as soon as it's written. Returns the new step ids.",
      inputSchema: {
        ...workspaceField,
        titles: z.array(z.string().min(1).max(60)).min(1).max(6),
        after: z.string().optional().describe("Step id to add them after; defaults to where the learner is"),
      },
    },
    async ({ workspace, titles, after }) =>
      fromResponse(
        await ctx.bridge.send({
          op: "add_steps",
          workspace: ctx.session.resolve(workspace),
          titles,
          ...(after ? { after } : {}),
        }),
      ),
  );

  server.registerTool(
    "add_chapter",
    {
      title: "Add a chapter to the lesson",
      description:
        'Starts a new chapter in this lesson and takes the learner there as soon as its first step is written; the chapter they were in stays in the outline to go back to. Use it instead of a separate page, document or artifact. If they want the lesson itself to be different ("use my camera", "skip the basics", "do it with my numbers", "this isn\'t what I meant"), position: "instead" puts it in place of their chapter and every one after it, so plan all they still need: never leave what they turned down ahead of them, or what they asked for behind it. Otherwise position: "after" the learner\'s chapter (default: keep going, go deeper, practise, a recap to remember it by), "before" it (they\'re missing the basics: "explain from the ground up" is a basics chapter before this one), or "end". A chapter at the end continues the visual: its steps build on what the last chapter left, by id. One placed before or between others is a side trip: it starts from the visual the chapters before it leave (startsWith in the reply), the chapters after it don\'t see its changes, and finishing it returns the learner to where they were. Give it a short title and plan its steps (like open_lesson), then write each with write_step. Returns the chapter id and the new step ids.',
      inputSchema: {
        ...workspaceField,
        teaching,
        title: z.string().min(1).max(80).describe("The chapter's title, e.g. 'Handshakes in a ring'"),
        steps: z.array(z.string().min(1).max(60)).min(1).max(8).describe("Step titles, in order"),
        position: z
          .enum(["before", "after", "end", "instead"])
          .optional()
          .describe("Where it goes, relative to the learner's chapter; default after. instead: replaces theirs and every one after it"),
      },
    },
    async ({ workspace, title, steps, position, teaching: brief }) => {
      const result = fromResponse(
        await ctx.bridge.send({
          op: "add_chapter",
          workspace: ctx.session.resolve(workspace),
          title,
          steps,
          ...(brief?.practice ? { practice: true } : {}),
          ...(position ? { position } : {}),
        }),
      );
      const caution = subjectCaution([title, ...steps].join(" "));
      if (!result.isError && caution) result.content.push({ type: "text", text: caution });
      if (!result.isError && brief) result.content.push({ type: "text", text: reminder(brief) });
      return result;
    },
  );

  server.registerTool(
    "go_to_step",
    {
      title: "Take the learner to a step",
      description:
        "Takes the learner to a written step, to answer a question about it: they see that step's visual while you answer in chat. set moves its values so the visual shows what you're explaining, e.g. {n: 6}; they glide there. Use read_activity's plan for step ids. Returns the step's values.",
      inputSchema: {
        ...workspaceField,
        step: z.string().describe("Step id from the plan, e.g. 's2'"),
        set: z
          .record(z.string(), z.union([z.number(), z.string().min(1).max(200)]))
          .optional()
          .describe("Values to set, as numbers or expressions over the step's values"),
      },
    },
    async ({ workspace, step, set }) =>
      fromResponse(
        await ctx.bridge.send({
          op: "go_to_step",
          workspace: ctx.session.resolve(workspace),
          step,
          ...(set ? { set } : {}),
        }),
      ),
  );
}
