// The review studio's dev-server side (?view=studio): reads and writes each kit's
// plan, mockups, gate results and review notes on disk, so the reviewer and the
// builder agents share one place. Dev only: `vite` serves it, builds don't include it.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, watch, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import type { Plugin } from "vite";
import { qualityFingerprint } from "../scripts/lib/quality-inputs.mjs";
import { fresh } from "./fresh.ts";

const ROOT = resolve(import.meta.dirname, "..");
const KITS = join(ROOT, "kits");

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".md": "text/markdown",
};

const read = (file: string, fallback: unknown) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);

/** What the studio lists for each kit folder (a kit may be only a concept so far). */
function summary(id: string, fingerprint?: string) {
  const dir = join(KITS, id);
  const report = join(ROOT, ".kitcheck", id, "report.json");
  const saved = read(report, null) as { fingerprint: string; gates: { name: string; problems: string[] }[] } | unknown[] | null;
  const stale = saved && (Array.isArray(saved) || saved.fingerprint !== (fingerprint ?? qualityFingerprint(ROOT)));
  const gates = stale ? [{ name: "Needs a fresh run", problems: ["These results do not match the current inputs."] }] : saved && !Array.isArray(saved) ? saved.gates : null;
  const notes = (read(join(dir, "review", "notes.json"), { notes: [] }) as { notes: { status: string }[] }).notes;
  const examples = existsSync(join(dir, "examples")) ? readdirSync(join(dir, "examples")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")) : [];
  const shots = existsSync(join(ROOT, ".kitcheck", id)) ? readdirSync(join(ROOT, ".kitcheck", id)).filter((f) => f.startsWith("gallery-") && f.endsWith(".png")) : [];
  return {
    id,
    status: read(join(dir, "review", "status.json"), { stage: existsSync(join(dir, "src")) ? "building" : "concept", round: 0 }),
    idea: existsSync(join(dir, "idea", "index.html")),
    spec: existsSync(join(dir, "SPEC.md")),
    built: existsSync(join(dir, "src", "ui.ts")),
    examples,
    gates: gates && { at: statSync(report).mtimeMs, failed: gates.filter((g) => g.problems.length).map((g) => ({ name: g.name, problems: g.problems.slice(0, 40) })), passed: gates.filter((g) => !g.problems.length).map((g) => g.name) },
    shots,
    notes: { open: notes.filter((n) => n.status === "open").length, fixed: notes.filter((n) => n.status === "fixed").length, proposed: notes.filter((n) => n.status === "proposed").length },
  };
}

const COVERAGE = join(ROOT, ".coverage");
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** Every coverage run report, trimmed to what the studio's Runs view shows. */
function coverageReports() {
  if (!existsSync(COVERAGE)) return [];
  return readdirSync(COVERAGE)
    .filter((f) => f.endsWith("-report.json"))
    .flatMap((f) => {
      try {
        const r = JSON.parse(readFileSync(join(COVERAGE, f), "utf8"));
        return [{
          tag: f.slice(0, -"-report.json".length),
          at: new Date(statSync(join(COVERAGE, f)).mtimeMs).toISOString(),
          provider: r.provider,
          requestedModel: r.requestedModel ?? null,
          expected: r.expected ?? r.results?.length ?? 0,
          completed: r.completed ?? 0,
          stale: !!r.stale,
          results: (r.results ?? []).map((x: { id: string; complete?: boolean; error?: string; saved?: { name?: string; steps?: number; planned?: number }; sheet?: boolean; elapsedSeconds?: number }) => ({
            id: x.id, complete: !!x.complete, error: x.error, name: x.saved?.name, steps: x.saved?.steps, planned: x.saved?.planned, sheet: !!x.sheet, seconds: x.elapsedSeconds,
          })),
        }];
      } catch {
        return [];
      }
    });
}

/** Serves a file from inside `base` only. */
function file(res: ServerResponse, base: string, rel: string) {
  const path = normalize(join(base, rel || "index.html"));
  if (!path.startsWith(base) || !existsSync(path) || statSync(path).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(path));
}

const json = (res: ServerResponse, value: unknown) => {
  res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
};

const body = (req: IncomingMessage) =>
  new Promise<unknown>((done, fail) => {
    let text = "";
    req.on("data", (c) => (text += c));
    req.on("end", () => {
      try {
        done(JSON.parse(text));
      } catch (e) {
        fail(e);
      }
    });
  });

export function studio(): Plugin {
  return {
    name: "exa-studio",
    apply: "serve",
    configureServer(server) {
      // Lesson files are outside the app folder, so the dev server isn't watching for new
      // ones: tell it, and the studio's lesson list (a glob in app/src/dev/script.ts) updates.
      const runs = fresh(ROOT, (file) => {
        server.watcher.add(file);
        server.watcher.emit("add", file);
      });
      // The same for lesson files anyone else adds (a builder's prototype lessons, a coverage
      // run): new files and folders under kits/ would otherwise wait for a restart.
      const lessonFile = /^[^/]+\/(?:(?:idea|review)\/lessons|examples)\/[^/]+\.json$/;
      const known = new Set<string>();
      const watcher = watch(KITS, { recursive: true }, (_event, name) => {
        if (!name || !lessonFile.test(String(name))) return;
        const file = join(KITS, String(name));
        if (known.has(file) || !existsSync(file)) return;
        known.add(file);
        server.watcher.add(file);
        server.watcher.emit("add", file);
      });
      server.httpServer?.on("close", () => watcher.close());
      server.httpServer?.on("close", runs.stop);
      process.on("exit", runs.stop);
      server.middlewares.use("/__studio", (req, res, next) => {
        const [path = ""] = (req.url ?? "").split("?");
        const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
        void (async () => {
          if (parts[0] === "proto.js") return file(res, join(ROOT, "app", "src", "dev", "proto"), "proto.js");
          if (parts[0] === "fresh") return json(res, await runs.handle(req.method ?? "GET", req.method === "POST" ? await body(req) : undefined));
          if (parts[0] === "runs") {
            // Coverage runs (scripts/coverage.mjs): each report, and each lesson's contact sheet.
            if (parts.length === 1) return json(res, coverageReports());
            const [tag = "", sheet = ""] = parts.slice(1);
            if (!SLUG.test(tag) || !/^[a-z0-9][a-z0-9-]*\.png$/.test(sheet)) return void res.writeHead(404).end();
            return file(res, COVERAGE, `${tag}-${sheet}`);
          }
          if (parts[0] !== "kits") return next();
          if (parts.length === 1) {
            const ids = readdirSync(KITS).filter((id) => id !== "core" && statSync(join(KITS, id)).isDirectory() && ["SPEC.md", "idea", "src/ui.ts"].some((f) => existsSync(join(KITS, id, f))));
            const fingerprint = qualityFingerprint(ROOT);
            return json(res, ids.map((id) => summary(id, fingerprint)));
          }
          const id = parts[1]!;
          if (!/^[a-z][a-z0-9-]*$/.test(id) || !existsSync(join(KITS, id))) return void res.writeHead(404).end();
          const dir = join(KITS, id);
          const what = parts[2];
          if (what === "spec") return file(res, dir, "SPEC.md");
          if (what === "idea") return file(res, join(dir, "idea"), parts.slice(3).join("/"));
          if (what === "shots") return file(res, join(ROOT, ".kitcheck", id), parts.slice(3).join("/"));
          if (what === "notes" || what === "status") {
            const target = join(dir, "review", `${what}.json`);
            if (req.method === "PUT") {
              mkdirSync(join(dir, "review"), { recursive: true });
              writeFileSync(target, `${JSON.stringify(await body(req), null, 2)}\n`);
            }
            return json(res, read(target, what === "notes" ? { notes: [] } : summary(id).status));
          }
          res.writeHead(404).end();
        })().catch((e: Error) => {
          res.writeHead(500).end(e.message);
        });
      });
    },
  };
}
