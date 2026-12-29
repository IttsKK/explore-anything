// Tokens per answer from coverage logs (.coverage/<TAG>-<id>.log), one table per tag, so
// runs can be compared: Explore Anything lessons (scripts/coverage.mjs) against HTML pages
// or a run before a change against one after.
//
//   node scripts/tokens.mjs cover5 html
//
// out: tokens the model wrote (the slow, costly part). in: context read fresh. cached: context
// re-read from the prompt cache on each turn (much cheaper per token). Logs from before agents
// printed tokens are read from the agent's saved Claude Code transcript instead.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const OUT = new URL("../.coverage/", import.meta.url).pathname;
const tags = process.argv.slice(2);
if (!tags.length) throw new Error("Usage: node scripts/tokens.mjs <tag> [tag…]");

const PROJECTS = join(homedir(), ".claude/projects");
let transcripts;
/** A session's transcript, for logs written before agents printed their tokens. */
function fromTranscript(session) {
  transcripts ??= Object.fromEntries(
    (existsSync(PROJECTS) ? readdirSync(PROJECTS) : []).flatMap((d) => readdirSync(join(PROJECTS, d)).filter((f) => f.endsWith(".jsonl")).map((f) => [f.slice(0, -6), join(PROJECTS, d, f)])),
  );
  const file = transcripts[session];
  if (!file) return undefined;
  const turns = new Map();
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(line);
    if (e.type === "assistant" && e.message?.usage) turns.set(e.message.id, e.message.usage);
  }
  const t = { out: 0, in: 0, cached: 0 };
  for (const u of turns.values()) {
    t.out += u.output_tokens ?? 0;
    t.in += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
    t.cached += u.cache_read_input_tokens ?? 0;
  }
  return t;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? Math.round(s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

for (const tag of tags) {
  const rows = [];
  for (const f of readdirSync(OUT).filter((f) => f.startsWith(`${tag}-`) && f.endsWith(".log"))) {
    const log = readFileSync(join(OUT, f), "utf8");
    const line = log.match(/tokens out (\d+), in (\d+), cached (\d+)/);
    const t = line ? { out: +line[1], in: +line[2], cached: +line[3] } : fromTranscript(log.match(/^session (\S+)/m)?.[1]);
    const secs = Number(log.match(/── reply \((\d+)s/)?.[1] ?? 0);
    if (t) rows.push({ id: f.slice(tag.length + 1, -4), ...t, secs });
  }
  console.log(`\n${tag}: ${rows.length} answers`);
  console.table(rows);
  console.log(`median: out ${median(rows.map((r) => r.out))}, in ${median(rows.map((r) => r.in))}, cached ${median(rows.map((r) => r.cached))}, ${median(rows.map((r) => r.secs))}s`);
}
