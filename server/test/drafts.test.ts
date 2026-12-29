import { expect, it, vi } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DraftBridge, fetchDraft } from "../src/drafts.ts";
import { remoteUnavailable } from "../src/bridge.ts";
import { paths } from "../src/paths.ts";
import { acceptFile } from "../src/remote.ts";
import { MockBridge, testKit } from "./fixture.ts";

const fresh = {op:"open_workspace" as const,title:"Offline",plan:["First"]};
const key = "a".repeat(48);
const offline = new MockBridge(()=>({ok:false,error:{code:"unavailable",message:remoteUnavailable}}));
const drafts = () => new DraftBridge(offline,key,[testKit]);

it("authors offline across restarts, validates imports and never overwrites progress", async()=>{
  const open = await drafts().send(fresh);
  if(!open.ok) throw Error(open.error.message);
  const {workspace} = open.result as {workspace:string};
  const read = vi.fn(()=>readFileSync(join(paths.remote(),"drafts",workspace+".json"),"utf8"));
  writeFileSync(acceptFile(),JSON.stringify({peers:[{host:"test",draftKey:key}]}));
  expect(()=>fetchDraft("../../test",[testKit],read)).toThrow();
  expect(()=>fetchDraft("ws-"+"0".repeat(32),[testKit],read)).toThrow();
  expect(read).not.toHaveBeenCalled();
  expect(()=>fetchDraft(workspace,[testKit],read)).toThrow(/still being written/);
  const step = {op:"write_step" as const,workspace,step:"s1",content:{text:"Explore.",changes:[{do:"add" as const,items:[{kind:"test.dial",display:{},state:{value:3}}]}]}};
  expect((await drafts().send({...step,step:"s2"})).ok).toBe(false);
  const done = await drafts().send(step);
  expect(done).toMatchObject({ok:true,result:{link:"explore-anything://open/"+workspace,unwritten:[]}});
  expect(JSON.stringify(done)).not.toContain(key);
  expect(()=>fetchDraft(workspace,[testKit],()=>JSON.stringify([fresh,{op:"act",workspace,component:"dial",action:"x"}]))).toThrow();
  fetchDraft(workspace,[testKit],read);
  const file = join(paths.workspaces(),workspace+".json");
  expect(JSON.parse(readFileSync(file,"utf8")).workspace.steps.s1.text).toBe("Explore.");
  writeFileSync(file,"learner progress");
  fetchDraft(workspace,[testKit],read);
  expect(readFileSync(file,"utf8")).toBe("learner progress");
});
it("keeps live lessons live and never duplicates a timed-out write",async()=>{
  expect(await new DraftBridge(new MockBridge(),key,[testKit]).send(fresh)).toMatchObject({ok:true,result:{workspace:"ws-1"}});
  const timeout = new MockBridge(()=>({ok:false,error:{code:"unavailable",message:"timed out"}}));
  expect(await new DraftBridge(timeout,key,[testKit]).send(fresh)).toMatchObject({ok:false});
});

it("sends edits to the live app after import and discards the stale draft",async()=>{
  const open = await drafts().send(fresh);
  if (!open.ok) throw Error(open.error.message);
  const {workspace} = open.result as {workspace:string};
  const bridge = new DraftBridge(new MockBridge(),key,[testKit]);
  expect(await bridge.send({op:"write_step",workspace,step:"s1",content:{text:"Updated"}}))
    .toMatchObject({ok:true,result:{done:"write_step"}});
  expect((await drafts().send({op:"read_activity",workspace})).ok).toBe(false);
});

it("withholds the offline link until a repeated scene or missing attempt is repaired", async () => {
  for (const practice of [false, true]) {
    const opened = await drafts().send({ ...fresh, practice, plan: ["Start", "Inspect", "Apply"] });
    if (!opened.ok) throw Error(opened.error.message);
    const { workspace } = opened.result as { workspace: string };
    const base = { op: "write_step" as const, workspace };
    const changes = [{ do: "add" as const, items: [{ id: "dial", kind: "test.dial", display: {}, state: { value: 3 } }] }];
    expect(await drafts().send({ ...base, step: "s2", content: { text: "Too early.", changes } })).toMatchObject({
      ok: false, error: { message: expect.stringMatching(/Write s1/) },
    });
    expect(await drafts().send({ ...base, step: "s1", content: { text: "Watch the dial.", changes } })).toMatchObject({ ok: true });
    const content = { text: "Look again.", changes: [{ do: "update" as const, patches: [{ id: "dial", state: { value: 3 } }] }] };
    expect(await drafts().send({ ...base, step: "s2", content })).toMatchObject({ ok: true });
    expect(await drafts().send({ ...base, step: "s3", content })).toMatchObject({
      ok: false, error: { message: expect.stringMatching(practice ? /learner attempt/ : /repeat the same visual/) },
    });
    const task = { type: "choice" as const, prompt: "What would doubling this give?", options: [
      { label: "6", correct: true, feedback: "Two groups of three make six." },
      { label: "5", correct: false, feedback: "Adding two differs from doubling." },
    ] };
    expect(await drafts().send({ ...base, step: "s3", content: { ...content, task } })).toMatchObject({ ok: true, result: { link: "explore-anything://open/" + workspace } });
  }
});
