import { liveHelp, toolboxes } from "../live-guide.ts";
import { componentHelp, componentNames } from "../composition.ts";
import { advancedGuide } from "../advanced.ts";
import { teachingIdeas } from "../patterns.ts";
import { authoringTopics, describeKits, jsonSchema } from "@explore/engine";
import { findIcons } from "@explore/kit-core";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { componentEntries, createSearch, madeFor } from "../discovery.ts";
import type { ToolContext } from "./context.ts";
import { fail, ok } from "./result.ts";

export function registerKitTools(server: McpServer, ctx: ToolContext): void {
  const live = ctx.kits.some((k) => k.id === "scene");
  const parts = componentEntries(ctx.kits);
  const everything = createSearch([...parts, ...ctx.recipes.entries]);
  // A machine or a moving thing is better written as a live scene than scrubbed as a schematic,
  // so with live scenes around, sketch and its recipes are found by asking for them (kinds, recipe), not offered.
  const search = live
    ? createSearch([
        ...parts.filter((e) => !e.fallback).map((e) => (e.id === "scene.live" ? { ...e, fallback: true } : e)),
        ...ctx.recipes.entries.filter((e) => e.type === "recipe" && !e.requires?.includes("sketch.drawing")),
        ...toolboxes.map((t) => ({ ...t, type: "toolbox" as const })),
      ])
    : everything;
  // A recipe that matched is about this subject; after those, a live scene and the toolboxes it can use, before any plain component.
  const rank = (h: { id: string; type: string }) => (h.type === "recipe" ? 0 : h.id === "scene.live" ? 1 : h.type === "toolbox" ? 2 : 3);
  // Codex took a short list for "this can't be shown" and answered in chat: say what to do next instead.
  const YOURS = 'Nothing ready-made fits closer, which is usual: write it yourself as a live scene, whatever the subject (a knot being tied, a thousand coin flips), with any toolbox listed here. Next: list_kits({component:"Live"}), then open_lesson. The question isn\'t answered until that lesson is open: don\'t answer it in chat first';
  const point = (...said: (string | undefined)[]) => {
    const made = madeFor(parts, ...said);
    for (const m of made) ctx.session.pointed.add(m.id);
    return made;
  };
  const offer = <T extends { id: string; type: string; use: string }>(hits: T[], query: string) => {
    // One that models the very thing they named beats writing it again.
    const made = point(query);
    if (made.length) return [...made, ...hits.filter((h) => !made.some((m) => m.id === h.id))].slice(0, 5);
    if (!live || !hits.some((h) => h.id === "scene.live")) return hits;
    const sorted = [...hits].sort((a, b) => rank(a) - rank(b));
    return sorted[0]!.id === "scene.live" ? [{ ...sorted[0]!, use: YOURS, fallback: undefined }, ...sorted.slice(1)] : sorted;
  };
  server.registerTool(
    "list_kits",
    {
      title: "List kits",
      description:
        "For compact JSX pass component alone (Counts, Plot, Market, Distribution, Flow); authoring:true gives advanced syntax. For a lesson, first pass ideas alone with the learner’s question for optional teaching approaches without choosing a tool. Then pass query with the desired visual behavior to find up to five relevant tools. Combining kinds and query returns component notes with relevant reusable scenes. Use kinds for component notes, technique for a reusable step or recipe for its interface. Use write_step with recipe to apply either directly. Use topic with one exact kind to get a small schema for the named part. Use detail: schema for the entire component. Use technique for a small reusable worked step, or icons to find designed parts.",
      inputSchema: {
        component: z.string().min(1).max(60).optional(),
        authoring: z.boolean().optional(),
        ideas: z.string().trim().min(1).max(800).optional(),
        query: z.string().trim().min(1).max(800).optional(),
        recipe: z.string().max(60).optional(),
        kinds: z.array(z.string()).min(1).max(4).optional().describe("Component kinds or kit IDs"),
        detail: z.enum(["compact", "schema"]).optional(),
        topic: z.string().max(60).optional().describe("One named schema topic from the compact component notes"),
        technique: z.string().max(60).optional().describe("Technique ID from search"),
        icons: z
          .string()
          .max(60)
          .optional()
          .describe(
            'A few words for a real thing to picture, e.g. "boiler", "water pump", "lungs": the closest icon names, best first',
          ),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ component, authoring, ideas, query, recipe, kinds, icons, detail, technique, topic }) => {
      if (authoring) return ok(advancedGuide);
      if (component) {
        const guide = live && liveHelp(component);
        // Agents send a search along with this: it's answered too, or they never learn what it would have found.
        const made = guide ? point(query, ideas) : [];
        if (guide) return ok(made.length ? { first: made, ...guide } : guide);
        const help = componentHelp(component);
        if (help && ctx.kits.some((k) => k.components.some((c) => k.id + "." + c.type === help.kind))) return ok(help);
        // Agents ask here for anything a search named, so any kit or component answers, by kind, name or title.
        const asked = component.toLowerCase();
        const kinds = ctx.kits.flatMap((k) =>
          k.components
            .filter((c) => [k.id, k.name, k.id + "." + c.type, c.type, c.title].some((name) => name.toLowerCase() === asked))
            .map((c) => k.id + "." + c.type),
        );
        for (const kind of kinds) ctx.session.pointed.add(kind);
        return kinds.length
          ? ok(describeKits(ctx.kits, "compact", kinds))
          : fail(
              "No component by that name. Available: " +
                [...(live ? ["Live", ...toolboxes.map((t) => t.id)] : []), ...componentNames, ...parts.map((p) => p.id)].join(", "),
            );
      }
      if (ideas) {
        const found = query ? offer(search(query), query + " " + ideas) : point(ideas);
        return ok({ ...teachingIdeas(ideas), ...(found.length ? { found } : {}) });
      }
      if (
        [kinds ? undefined : query, recipe, kinds, icons, technique].filter((value) => value !== undefined).length > 1
      )
        return fail("Choose one of query, recipe, kinds, icons or technique.");
      if (topic !== undefined) {
        if (detail || kinds?.length !== 1 || !kinds[0]?.match(/^[^.]+[.][^.]+$/))
          return fail("A topic requires one exact component kind and no detail argument.");
        const [kit, component] = kinds[0].split(".");
        const spec = ctx.kits.find((entry) => entry.id === kit)?.components.find((entry) => entry.type === component);
        const topics = spec && authoringTopics(spec);
        if (!topics || !Object.hasOwn(topics, topic))
          return fail(`Unknown schema topic. Available: ${Object.keys(topics ?? {}).join(", ") || "none"}`);
        return ok({ kind: kinds[0], topic, schema: jsonSchema(topics[topic]!) });
      }
      if (detail && !kinds) return fail("detail requires kinds.");
      if (query && !kinds) return ok(offer(search(query), query));
      if (recipe !== undefined || technique !== undefined) {
        const id = recipe ?? technique!;
        const entry = ctx.recipes.entries.find((item) => item.id === id);
        if (!entry) return fail("Unknown recipe or technique. Search with query.");
        try {
          const step = ctx.recipes.load(id);
          if (technique !== undefined && entry.type === "technique") return ok({ use: entry.use, step });
          const values = Object.assign(
            {},
            ...(step.changes?.flatMap((change) => (change.do === "define" ? [change.values ?? {}] : [])) ?? []),
          );
          const inputs = Object.fromEntries((step.controls ?? []).map((name) => [name, values[name]]));
          const exampleControl = step.controls?.[0];
          const control = exampleControl && values[exampleControl];
          const target = control && (control.value === control.max ? control.min : control.max);
          const followUp =
            exampleControl && target !== undefined ? { do: "set", values: { [exampleControl]: target } } : undefined;
          return ok({
            id,
            use: entry.use,
            controls: step.controls,
            inputs,
            readouts: step.readouts,
            text: step.text,
            task: step.task && { type: step.task.type, prompt: step.task.prompt },
            reuse: "Apply once. Later steps inherit this scene. Omit recipe and append changes using existing IDs.",
            walkthrough: entry.walkthrough,
            exampleChange: entry.walkthrough?.[1] ? { do: "set", values: entry.walkthrough[1].at } : followUp,
            items: step.changes?.flatMap((change) =>
              change.do === "add"
                ? change.items.map(({ id, kind, state }) => {
                    const details =
                      kind === "sketch.drawing" && state && typeof state === "object" && "details" in state
                        ? state.details
                        : undefined;
                    const tappable = Array.isArray(details)
                      ? details.map((part) => part?.title).filter((title) => typeof title === "string")
                      : undefined;
                    return { id, kind, tappable };
                  })
                : [],
            ),
          });
        } catch {
          return fail("Recipe data could not be loaded. Choose another result.");
        }
      }
      if (icons !== undefined) {
        const names = findIcons(icons, 10);
        return ok({
          icons: names,
          use: names.length
            ? `{"kind": "icon", "name": "${names[0]}", "x": 20, "y": 30, "size": 12} in a sketch; "icon": "${names[0]}" on a flow node`
            : "No match: try a simpler or more general word (pump, not centrifugal pump)",
        });
      }
      if (kinds) {
        if (detail === "schema" && (kinds.length !== 1 || !kinds[0]?.match(/^[^.]+[.][^.]+$/)))
          return fail("Request one exact component kind for its schema.");
        const view = describeKits(ctx.kits, detail === "schema" ? "full" : "compact", kinds);
        if (!view.length)
          return fail("No matching kit or component. Call list_kits without arguments to discover kinds.");
        for (const kit of view) for (const c of kit.components) ctx.session.pointed.add(c.kind);
        if (!query || detail === "schema") return ok(view);
        const matches = everything(query).filter((hit) => hit.type === "recipe");
        return ok(
          view.map((kit) => {
            const recipes = matches
              .filter((hit) =>
                hit.requires?.some((kind) => kit.components.some((component) => component.kind === kind)),
              )
              .slice(0, 2);
            return recipes.length ? { recipes, ...kit } : kit;
          }),
        );
      }
      // An agent that asks for everything, then sees no cat among the graphs, gives up: the scene it writes comes first.
      const all = describeKits(ctx.kits, "summary");
      return ok(live ? [{ id: "scene.live", use: YOURS }, ...all] : all);
    },
  );
}
