import { randomBytes, createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addChapter, addSteps, createWorkspace, Failure, Registry, toDocument, writeStep } from "@explore/engine";
import { Request, type Response, type KitManifest, type Workspace } from "@explore/protocol";
import { paths } from "./paths.ts";
import { acceptFile } from "./remote.ts";
import { remoteUnavailable, type Bridge } from "./bridge.ts";

const maxBytes = 2_000_000;
const draftPath = (id: string) => join(paths.remote(), "drafts", id + ".json");
const sign = (nonce: string, key: string) => nonce + createHmac("sha256",key).update(nonce).digest("hex").slice(0,16);
function matches(id: string, key: string) {
  return /^ws-[a-f0-9]{32}$/.test(id) && sign(id.slice(0,19), key) === id;
}

// Replay only validated authoring operations, never raw workspace files supplied by a peer.
function replay(id: string, data: unknown, registry: Registry, authoring = false) {
  if (!Array.isArray(data) || data.length > 128) throw Error("Invalid draft size");
  let ws: Workspace | undefined;
  let extra = {};
  for (const raw of data) {
    const req = Request.parse(raw);
    if (!ws) {
      if (req.op !== "open_workspace" || req.workspace || !req.title || !(req.chapters ?? req.plan)) throw Error("Expected a new lesson");
      ws = { ...createWorkspace(req.title, (req.chapters ?? req.plan)!, {practice: !!req.practice, figures:!!req.figures,...(req.topic ? {topic:req.topic}:{})}), id };
      continue;
    }
    if (!("workspace" in req) || req.workspace !== id) throw Error("Wrong draft");
    if (req.op === "write_step") {
      const result = writeStep(ws, req.step, req.content, registry, authoring && raw === data.at(-1));
      ws = result.workspace;
      extra = {step:req.step,warnings:result.warnings};
    } else if (req.op === "add_steps" || req.op === "add_chapter") {
      const result = req.op === "add_steps" ? addSteps(ws,req.titles,req.after) : addChapter(ws,req.title,req.steps,req.position, req.practice);
      ws = result.workspace;
      extra = {added:result.ids,...("chapter" in result ? {chapter:result.chapter}:{})};
    } else throw Error("Unsupported draft operation");
  }
  if (!ws) throw Error("Empty draft");
  const unwritten = ws.plan.filter(p=>!ws.steps[p.id]).map(p=>p.id);
  return {ws,unwritten,extra};
}

export class DraftBridge implements Bridge {
  private registry: Registry;
  constructor(private live: Bridge, private key: string, kits: readonly KitManifest[]) {
    this.registry = new Registry([...kits]);
  }
  close() { this.live.close(); }
  async send(req: Request): Promise<Response> {
    try {
      const fresh = req.op === "open_workspace" && !req.workspace;
      const id = fresh ? sign("ws-" + randomBytes(8).toString("hex"),this.key) : ("workspace" in req && req.workspace) || "";
      if (!fresh && (!matches(id,this.key) || !existsSync(draftPath(id)))) return this.live.send(req);
      const history: unknown[] = fresh ? [] : JSON.parse(readFileSync(draftPath(id),"utf8"));
      // Once imported the app owns subsequent edits and learner progress.
      // Try the app first, including after a restart. Only a failed dial is
      // safe to retry offline: a timed-out write might already have committed.
      const live = await this.live.send(req);
      if (live.ok) {
        if (!fresh) rmSync(draftPath(id),{force:true});
        return live;
      }
      const disconnected = live.error.code === "unavailable" && live.error.message === remoteUnavailable;
      const awaitingImport = !fresh && live.error.code === "not_found" && live.error.message.startsWith("No lesson ");
      if (!disconnected && !awaitingImport) return live;
      if (req.op === "act" || req.op === "go_to_step") return live;
      const save = fresh || req.op === "write_step" || req.op === "add_steps" || req.op === "add_chapter";
      if (save) history.push(req);
      const raw = JSON.stringify(history);
      if (Buffer.byteLength(raw)>maxBytes) throw Error("Draft too large. Start another lesson.");
      const {ws,unwritten,extra} = replay(id,history,this.registry,save);
      if (save) {
        mkdirSync(join(paths.remote(),"drafts"),{recursive:true,mode:0o700});
        const tmp = draftPath(id)+"."+randomBytes(8).toString("hex");
        writeFileSync(tmp,raw,{mode:0o600,flag:"wx"});
        renameSync(tmp,draftPath(id));
      }
      const link = "explore-anything://open/"+id;
      return {ok:true,result:{workspace:id,title:ws.title,offline:true,plan:ws.plan.map(p=>({id:p.id,title:p.title,written:!!ws.steps[p.id]})),
        ...extra,unwritten,...(unwritten.length ? {next:"Explore Anything is closed. Continue writing all steps here. No learner activity is available."} :
          {link,next:"Lesson saved on this box. Reply with [Open in Explore Anything]("+link+") and the plain URL for copying. Do not say a window opened."})}};
    } catch(e) {
      if (e instanceof Failure) return {ok:false,error:e.toError()};
      return {ok:false,error:{code:"invalid",message:e instanceof Error ? e.message : "Could not save draft"}};
    }
  }
}

type Peer = {host:string; key?:string; draftKey:string};
function download(peer: Peer,id: string) {
  if (!/^(?:[\w][\w.-]*@)?[\w][\w.-]*$/.test(peer.host)) throw Error("Invalid peer");
  return execFileSync("/usr/bin/ssh",["-oBatchMode=yes","-oStrictHostKeyChecking=yes","-oConnectTimeout=6","-oClearAllForwardings=yes","-oForwardAgent=no",
    ...(peer.key ? ["-i",peer.key] : []),peer.host,"cat .explore-anything/remote/drafts/"+id+".json"],
    {timeout:12000,maxBuffer:maxBytes,encoding:"utf8",stdio:["ignore","pipe","pipe"]});
}

export function fetchDraft(id:string,kits:readonly KitManifest[],read = download) {
  const peers:Peer[] = JSON.parse(readFileSync(acceptFile(),"utf8")).peers ?? [];
  const peer = peers.find(p=>matches(id,p.draftKey));
  if (!peer) throw Error("Unrecognized lesson link");
  const dest = join(paths.workspaces(),id+".json");
  if (existsSync(dest)) return;
  const {ws,unwritten} = replay(id,JSON.parse(read(peer,id)),new Registry([...kits]));
  if (unwritten.length) throw Error("Lesson is still being written");
  mkdirSync(paths.workspaces(),{recursive:true,mode:0o700});
  const tmp = dest+"."+randomBytes(8).toString("hex");
  writeFileSync(tmp,JSON.stringify(toDocument(ws,kits)),{mode:0o600,flag:"wx"});
  try { linkSync(tmp,dest); } finally { rmSync(tmp,{force:true}); }
}
