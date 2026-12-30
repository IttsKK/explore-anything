import { startRemote } from "../background.ts";
import { discoverBoxes, distinctBoxes, installBox, resolveBox, type Box } from "../ssh.ts";
import { cancel, intro, isCancel, log, multiselect, outro, spinner } from "@clack/prompts";
import { detect, filterAgents, type Agent } from "../agents.ts";
import { downloadApp, hasApp, installLocalApp } from "../app.ts";
import type { Options } from "../args.ts";
import { addClaudeSettings } from "../claude.ts";
import { configureMcp } from "../mcp.ts";
import { mergeAgents, readRecord, writeRecord, type AgentRecord } from "../record.ts";
import { checkConnectUrl, hostOf, removeConnect, writeConnect } from "../remote.ts";
import { getAgent } from "../get-agent.ts";
import { installServerFile } from "../server-file.ts";
import { installSkill } from "../skill.ts";
import { stableNodePath } from "../node-path.ts";
import { VERSION } from "../version.ts";

const NO_AGENTS = `No AI agents found on this computer. Explore Anything works inside one: install Claude Code, Codex, Cursor, Antigravity or another agent that takes MCP servers, open it once, then run this again.
   Already have one? Add "npx -y explore-anything mcp" to its MCP servers. Agent on another computer? See npx explore-anything --help.`;

export async function setup(opts: Options): Promise<void> {
  intro("Explore Anything");
  // --connect: lessons open in the Explore Anything app on another computer, so none is installed here.
  const connect = opts.connect ? checkConnectUrl(opts.connect) : undefined;

  const explicit = opts.hermes ?? opts.openclaw;
  const saved = connect || opts.only || opts.exclude ? [] : discoverBoxes();
  const boxes = explicit ? [resolveBox(opts.hermes ? "hermes" : "openclaw", explicit, saved)] : distinctBoxes(saved);
  const found = explicit ? [] : filterAgents(await detect(), opts.only, opts.exclude);
  // Nothing to connect: offer to get one, rather than send them away.
  const ask = !explicit && !connect && !found.length && !boxes.length && !opts.only && !opts.exclude && !opts.yes && !opts.dryRun && process.stdin.isTTY;
  const fresh = ask ? await getAgent() : undefined;
  if (ask && !fresh && process.exitCode) return outro("Nothing else was changed.");
  const selected = fresh ? {chosen:[fresh.agent], targets:[] as Box[]} : explicit ? {chosen:found, targets:boxes} : await choose(found, boxes, opts);
  if (!selected) return;
  const {chosen, targets} = selected;
  if (!chosen.length && !targets.length) {
    outro(NO_AGENTS);
    if (connect) process.exitCode = 1;
    return;
  }
  if (opts.dryRun) {
    if (chosen.length) log.info(planText(chosen, opts));
    for (const box of targets) log.info("Would pair " + box.agent + " on " + box.host + " over SSH and Tailscale. Explore Anything starts at login on macOS.");
    outro("Dry run. Nothing was changed.");
    return;
  }

  if (targets.length && process.platform === "darwin") log.info("Explore Anything will start at login.");
  const previous = await readRecord();
  if (targets.length && previous?.remoteApp) throw Error("This computer already sends lessons to another app. Pair from the computer running Explore Anything.");
  if (!chosen.length) {
    if (!previous?.appPath || opts.app) {
      const s = spinner();
      s.start("Installing the Explore Anything app");
      try {
        const appPath = opts.app ? await installLocalApp(opts.app) : await downloadApp();
        await writeRecord({version:VERSION, serverPath:await installServerFile(), node:stableNodePath(), agents:previous?.agents ?? [], appPath, installedAt:new Date().toISOString()});
        s.stop("Explore Anything app installed");
      } catch (e) {
        s.error("Explore Anything app install failed");
        throw e;
      }
    }
    const failed = await pairBoxes(targets);
    if (failed) outro(`Could not finish on ${failed}. Fix the above and run this again.`);
    else outro(finishText([], targets, undefined));
    return;
  }
  const s = spinner();
  s.start(targets.length ? "Setting up this computer" : "Installing");
  const records: AgentRecord[] = [];
  const problems: string[] = [];
  let appPath = previous?.appPath;
  let serverPath: string, node: string;
  const connected = () => records.filter((r) => r.mcp).length;
  try {
    serverPath = await installServerFile();
    node = stableNodePath();
    for (const agent of chosen) {
      const mcp = configureMcp(agent.id, node, serverPath);
      if (!mcp.ok) problems.push(`${agent.name}: ${mcp.error}`);
      const record: AgentRecord = { id: agent.id, name: agent.name, mcp: mcp.ok };
      if (agent.id === "claude-code" && mcp.ok) {
        await addClaudeSettings().then(
          () => (record.settings = true),
          (e: Error) => problems.push(`Claude Code settings: ${e.message}`),
        );
      }
      records.push(record);
    }
    const skills = await installSkill(chosen.flatMap((a) => (a.skill ? [a.skill] : []))).catch((e: Error) => {
      problems.push(`Skill: ${e.message}`);
      return { installed: [] as string[], failed: [] as string[] };
    });
    for (const r of records) {
      const skill = chosen.find((a) => a.id === r.id)?.skill;
      if (skill && skills.installed.includes(skill)) r.skill = skill;
    }
    if (connect) {
      await writeConnect(connect);
    } else {
      await removeConnect();
      if (opts.browser) appPath = undefined;
      else if (opts.app) appPath = await installLocalApp(opts.app);
      else if (hasApp() && (!appPath || previous?.version !== VERSION)) {
        // Lessons still open without it, in the browser, so a failed download never stops the install.
        appPath = await downloadApp().catch((e: Error) => void problems.push(`${e.message} Lessons will open in your browser instead.`)) ?? appPath;
      }
    }
    const remoteApp = connect ? hostOf(connect) : undefined;
    await writeRecord({ version: VERSION, ...(appPath && !connect ? { appPath } : {}), serverPath, node, agents: mergeAgents(previous?.agents, records), ...(remoteApp ? { remoteApp } : {}), installedAt: new Date().toISOString() });
  } catch (e) {
    s.error("Install failed");
    throw e;
  }

  const remoteApp = connect ? hostOf(connect) : undefined;
  const ready = connected() > 0;
  // With remote targets the real success comes after they finish, so the local step stays quiet.
  const names = records.filter((r) => r.mcp).map((r) => r.name).join(", ");
  if (!ready) s.error("Explore Anything is partly installed");
  else s.stop(targets.length ? `Set up ${names}` : "Explore Anything is installed!");
  for (const p of problems) log.warn(p);
  if (ready && !connect && !appPath) log.info("Lessons will open in your browser.");
  if (!ready) {
    process.exitCode = 1;
    outro("Fix the above and run this again.");
    return;
  }
  const failed = await pairBoxes(targets);
  if (fresh) return outro(`Open a new terminal and type ${fresh.command}. It asks you to sign in the first time. Then ask it something, like "How does lock picking work?"`);
  if (failed) outro(`${names} is set up here, but not on ${failed}. Fix the above and run this again.`);
  else outro(finishText(records.filter((r) => r.mcp).map((r) => r.name), targets, remoteApp, !targets.length && !remoteApp));
}

// Pairs each remote box in turn. Failures are reported and set a failing exit code; returns the failed hosts.
async function pairBoxes(targets: Box[]): Promise<string> {
  const failed: string[] = [];
  for (const box of targets) {
    log.step(`Pairing ${AGENT_NAMES[box.agent]} on ${box.host}`);
    try {
      await installBox(box);
    } catch (e) {
      log.error((e as Error).message);
      failed.push(box.host);
    }
  }
  if (targets.length > failed.length) {
    try {
      if (!await startRemote((await readRecord())?.appPath)) log.warn("Open Explore Anything here for remote lessons.");
    } catch {
      log.warn("Could not start Explore Anything automatically. Open it here for remote lessons.");
    }
  }
  if (failed.length) process.exitCode = 1;
  return failed.join(", ");
}

export function finishText(local: string[], boxes: Box[], remoteApp: string | undefined, announced = false): string {
  const names = new Set(local);
  for (const box of boxes) names.add(box.agent === "hermes" ? "Hermes" : "the OpenClaw gateway");
  const agents = new Intl.ListFormat("en").format(names);
  return [
    announced ? "" : "Explore Anything is installed.",
    agents ? `Restart ${agents}.` : "",
    agents ? 'Then ask it something, like "How does lock picking work?"' : "",
    remoteApp ? `Lessons open on ${remoteApp}.` : "",
  ].filter(Boolean).join(" ");
}

async function choose(found: Agent[], boxes: Box[], opts: Options) {
  if (opts.yes || !process.stdin.isTTY || (!found.length && !boxes.length)) return {chosen:found, targets:[] as Box[]};
  const picked = await multiselect<string>({
    message: "Which agents should Explore Anything work with?",
    options: [...found.map((a) => ({ value: a.id as string, label: a.name })),
      ...boxes.map((b,i) => ({value:"ssh-"+i,label:remoteLabel(b,boxes)}))],
    initialValues: found.map((a) => a.id),
    required: true,
  });
  if (isCancel(picked)) {
    cancel("Nothing was changed.");
    return undefined;
  }
  return {chosen:found.filter((a) => picked.includes(a.id)), targets:boxes.filter((_,i) => picked.includes("ssh-"+i))};
}

const AGENT_NAMES = { hermes: "Hermes", openclaw: "OpenClaw" } as const;

// "Hermes (remote)"; the SSH host is added only when one agent has several remote targets.
export function remoteLabel(box: Box, boxes: Box[]): string {
  const many = boxes.filter((b) => b.agent === box.agent).length > 1;
  return `${AGENT_NAMES[box.agent]} (remote${many ? " · " + box.host : ""})`;
}

function planText(agents: Agent[], opts: Options): string {
  const lines = agents.map((a) => `  ${a.name}: MCP server${a.skill ? " + skill" : ""}${a.id === "claude-code" ? " + tool permission" : ""}`);
  lines.push(opts.connect ? `  App: none here; lessons open in Explore Anything on ${hostOf(opts.connect)}` : opts.app ? `  App: copy ${opts.app}` : `  Lessons: ${opts.browser || !hasApp() ? "open in your browser" : "open in the Explore Anything app, downloaded for this computer"}`);
  return `Would set up:\n${lines.join("\n")}`;
}
