// Fresh lessons for the review studio: a clean agent, with no personal settings, memory,
// plugins or knowledge of how a kit was built, answers a learner's question through the
// real MCP server. The lesson builds live in the studio's preview (a dev hub page), and
// is saved to kits/<kit>/review/lessons/ for review. Dev only.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface Run {
  id: string;
  kit: string;
  question: string;
  model?: string;
  resolvedModel?: string;
  /** At the concept stage the agent teaches with the concept (kits/<kit>/idea/kit.json). */
  concept: boolean;
  /** Without the kit: how an agent teaches the question with the other kits (a kit's lesson-first start). */
  without?: boolean;
  /** The lesson's name in the studio once saved: fresh-<kit>-<slug>. */
  name: string;
  /**
   * starting: building the server and starting the hub. waiting: for the preview to
   * connect. writing: the agent is at work. saved / no-lesson / failed: it's finished.
   */
  state: "starting" | "waiting" | "writing" | "saved" | "no-lesson" | "failed";
  /** The hub page for the preview, without theme. */
  page?: string;
  log: string[];
  error?: string;
  at: string;
}

// Exact model ids, so a run is the model it says it is rather than whatever an alias
// points at on this machine today. A run without a model gets the default.
const MODELS: Record<string, string> = { sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5", haiku: "claude-haiku-5-5" };
export const DEFAULT_MODEL = MODELS.sonnet!;
const modelFor = (asked?: string) => (asked && (MODELS[asked] ?? (Object.values(MODELS).includes(asked) ? asked : undefined))) || DEFAULT_MODEL;
const MAX_LOG = 600;

/** `saved` is told each lesson file written, so the dev server can pick it up. */
export function fresh(root: string, saved: (file: string) => void) {
  let run: Run | undefined;
  let hub: ChildProcess | undefined;
  let agent: ChildProcess | undefined;

  const say = (line: string) => {
    if (!run) return;
    run.log.push(line);
    if (run.log.length > MAX_LOG) run.log.splice(0, run.log.length - MAX_LOG);
  };

  function stop() {
    agent?.kill("SIGTERM");
    hub?.kill("SIGTERM");
    agent = hub = undefined;
  }

  function lines(child: ChildProcess, on: (line: string) => void) {
    let rest = "";
    const take = (chunk: Buffer) => {
      rest += String(chunk);
      const all = rest.split("\n");
      rest = all.pop() ?? "";
      all.forEach(on);
    };
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);
  }

  async function start(kit: string, question: string, model?: string, without = false) {
    stop();
    const id = Date.now().toString(36);
    // Each run gets an empty Explore Anything home; earlier runs' homes aren't needed once their lessons are saved.
    rmSync(join(root, ".studio", "fresh"), { recursive: true, force: true });
    const home = join(root, ".studio", "fresh", id, "home");
    mkdirSync(home, { recursive: true });
    const concept = !without && atConcept(root, kit);
    const current: Run = { id, kit, question, ...(model ? { model } : {}), concept, ...(without ? { without } : {}), name: `fresh-${kit}-${slugFor(root, kit, question)}`, state: "starting", log: [], at: new Date().toISOString() };
    run = current;
    say(`Building the MCP server from this checkout (server/), model ${current.model}`);
    const build = spawn(process.execPath, ["build.mjs"], { cwd: join(root, "server") });
    lines(build, say);
    const built = await new Promise<number | null>((done) => build.on("exit", done));
    if (run !== current) return;
    if (built !== 0) return void Object.assign(current, { state: "failed", error: "The server didn't build; see the log." });

    const env = { ...process.env, EXPLORE_HOME: home, ...(concept ? { EXPLORE_DEV_CONCEPT: join(root, "kits", kit) } : {}), ...(without ? { EXPLORE_DEV_WITHOUT: kit } : {}) };
    const h = spawn(process.execPath, [join(root, "server", "scripts", "hub.mjs")], { env });
    hub = h;
    lines(h, (line) => {
      if (run !== current) return;
      const open = line.match(/^open: (http\S+)/);
      if (open) {
        const url = new URL(open[1]!);
        current.page = `/${url.search}&embed${concept ? `&concept=${kit}` : ""}`;
        current.state = "waiting";
      } else if (line === "page connected" && current.state === "waiting") {
        write(current, env, home);
      } else if (line.startsWith("→ ")) say(`  ${line}`);
      if (line === "page connected" || line === "page closed") say(`(window ${line.split(" ")[1]})`);
    });
    h.on("exit", () => hub === h && (hub = undefined));
  }

  function write(current: Run, env: NodeJS.ProcessEnv, home: string) {
    current.state = "writing";
    const a = spawn(process.execPath, [join(root, "server", "scripts", "agent.mjs"), current.question], { env: { ...env, ...(current.model ? { AGENT_MODEL: current.model } : {}) } });
    agent = a;
    lines(a, (line) => {
      if (run !== current) return;
      if (line.startsWith("model ")) current.resolvedModel = line.slice(6);
      say(line);
    });
    a.on("exit", (code) => {
      if (agent === a) agent = undefined;
      if (run !== current) return;
      // The page saves a moment after the last change.
      setTimeout(() => {
        if (run !== current) return;
        try {
          const file = saveLesson(root, current, home);
          if (file) saved(file);
          current.state = file ? "saved" : code === 0 ? "no-lesson" : "failed";
          if (!file && code !== 0) current.error = "The agent stopped with an error; see the log.";
        } catch (e) {
          Object.assign(current, { state: "failed", error: (e as Error).message });
        }
      }, 1500);
    });
  }

  return {
    stop,
    async handle(method: string, input: unknown): Promise<unknown> {
      if (method === "POST") {
        const { kit, question, model, without } = (input ?? {}) as { kit?: string; question?: string; model?: string; without?: boolean };
        if (!kit || !/^[a-z][a-z0-9-]*$/.test(kit) || !existsSync(join(root, "kits", kit))) throw new Error("Unknown kit");
        if (!question?.trim() || question.length > 600) throw new Error("Ask a question (up to 600 characters)");
        void start(kit, question.trim(), modelFor(model), without === true);
      } else if (method === "DELETE") {
        stop();
        if (run) delete run.page;
        if (run && !["saved", "no-lesson", "failed"].includes(run.state)) Object.assign(run, { state: "failed", error: "Stopped." });
      }
      return run ?? null;
    },
  };
}

const FILLER = new Set("a an and are as at be but by can could do does for from how i im in is it its m me my new of on or s so the to what when where which why will with would you".split(" "));

/** Before a kit is built (concept or rework), fresh agents teach with its concept, if it describes one. */
function atConcept(root: string, kit: string): boolean {
  const dir = join(root, "kits", kit);
  if (!existsSync(join(dir, "idea", "kit.json"))) return false;
  const status = join(dir, "review", "status.json");
  const stage = existsSync(status) ? (JSON.parse(readFileSync(status, "utf8")) as { stage?: string }).stage : undefined;
  return stage === "concept" || stage === "rework" || !existsSync(join(dir, "src", "ui.ts"));
}

/** A short file name from the question's main words, not already taken. */
function slugFor(root: string, kit: string, question: string): string {
  const words = question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ");
  const base = words.filter((w) => !FILLER.has(w)).slice(0, 5).join("-") || "lesson";
  const dir = join(root, "kits", kit, "review", "lessons");
  let slug = base;
  for (let n = 2; existsSync(join(dir, `${slug}.json`)); n++) slug = `${base}-${n}`;
  return slug;
}

type Saved = { title: string; plan: { id: string; title: string }[]; steps: Record<string, Record<string, unknown>> };

/** Turns the workspace the agent made into a lesson file the studio replays. */
function saveLesson(root: string, run: Run, home: string): string | undefined {
  const dir = join(home, "workspaces");
  if (!existsSync(dir)) return undefined;
  const newest = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => join(dir, f))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (!newest) return undefined;
  const ws = (JSON.parse(readFileSync(newest, "utf8")) as { workspace: Saved }).workspace;
  const written = ws.plan.filter((p) => p.id in ws.steps);
  if (!written.length) return undefined;
  if (written.length !== ws.plan.length) throw new Error(`Agent wrote ${written.length} of ${ws.plan.length} planned steps.`);
  const lesson = {
    title: ws.title,
    plan: written.map((p) => p.title),
    steps: written.map((p) => step(ws.steps[p.id]!, p.title)),
    fresh: { question: run.question, model: run.resolvedModel ?? "unknown", ...(run.model ? { requestedModel: run.model } : {}), at: run.at, ...(run.concept ? { concept: true } : {}), ...(run.without ? { without: true } : {}) },
  };
  const out = join(root, "kits", run.kit, "review", "lessons");
  mkdirSync(out, { recursive: true });
  const file = join(out, `${run.name.slice(`fresh-${run.kit}-`.length)}.json`);
  writeFileSync(file, `${JSON.stringify(lesson, null, 2)}\n`);
  return file;
}

/** A written step as the AI would send it: no ids or bookkeeping, no empty lists. */
function step(s: Record<string, unknown>, planTitle: string) {
  const { id: _id, revision: _revision, title, ...rest } = s;
  const kept = Object.entries(rest).filter(([, v]) => !(Array.isArray(v) && !v.length));
  return { ...(title && title !== planTitle ? { title } : {}), ...Object.fromEntries(kept) };
}
