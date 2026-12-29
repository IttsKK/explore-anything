import { expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverBoxes, distinctBoxes, packageArchive, resolveBox } from "../src/ssh.ts";
import { execFileSync } from "node:child_process";
import { parse } from "../src/args.ts";

it("reads saved SSH destinations without carrying gateway secrets", () => {
  const home = mkdtempSync(join(tmpdir(),"exa-discovery-"));
  try {
    mkdirSync(join(home,".hermes"));
    mkdirSync(join(home,".openclaw"));
    writeFileSync(join(home,".hermes/gateway-connections.json"),JSON.stringify({connections:[
      {kind:"remote",host:"web"}, {kind:"ssh",host:"-oProxyCommand=bad"},
      {kind:"ssh",user:"me",host:"box",keyPath:"/key",token:"private"},
      {kind:"ssh",user:"me",host:"box"}
    ]}));
    writeFileSync(join(home,".openclaw/openclaw.json"),JSON.stringify({gateway:{remote:{sshTarget:"you@claw"}}}));
    const boxes = discoverBoxes(home);
    expect(boxes).toEqual([{agent:"hermes",host:"me@box",key:"/key"},{agent:"openclaw",host:"you@claw"}]);
    expect(resolveBox("hermes","box",boxes)).toEqual(boxes[0]);
    expect(resolveBox("openclaw","box",boxes)).toEqual({agent:"openclaw",host:"box"});
  } finally { rmSync(home,{recursive:true,force:true}); }
});

it("rejects mixed directions and SSH option injection", () => {
  expect(parse(["setup","--hermes","box"])).toMatchObject({hermes:"box"});
  for (const args of [["--openclaw","other"],["--connect","ws://other"],["--only","codex"]])
    expect(()=>parse(["setup","--hermes","box",...args])).toThrow();
  for (const host of ["-oProxyCommand=bad","a;id","x\ny","user@-option"])
    expect(()=>resolveBox("hermes",host,[])).toThrow();
});

it("prefers a saved MagicDNS name over its IP for the same SSH identity", () => {
  const peer = {DNSName:"box.example.ts.net.", TailscaleIPs:["100.64.0.1"]};
  const ip = {agent:"hermes" as const, host:"me@100.64.0.1",key:"a"};
  const name = {...ip,host:"me@box"};
  expect(distinctBoxes([ip,name],[peer])).toEqual([name]);
  for (const other of [{...name,key:"b"},{...name,host:"you@box"},{...name,host:"me@another"}])
    expect(distinctBoxes([ip,other],[peer])).toHaveLength(2);
});

it("sends everything the package ships to the other computer", () => {
  const root = mkdtempSync(join(tmpdir(),"exa-archive-"));
  try {
    mkdirSync(join(root,"dist/ui/assets"),{recursive:true});
    mkdirSync(join(root,"src"));
    for (const f of ["dist/cli.mjs","dist/server.mjs","dist/ui/index.html","dist/ui/assets/a.js","src/cli.ts"]) writeFileSync(join(root,f),"x");
    writeFileSync(join(root,"package.json"),JSON.stringify({files:["dist"]}));
    const sent = execFileSync("tar",["-tzf","-"],{input:packageArchive(root),encoding:"utf8"}).split("\n");
    expect(sent).toEqual(expect.arrayContaining(["package.json","dist/cli.mjs","dist/server.mjs","dist/ui/index.html","dist/ui/assets/a.js"]));
    expect(sent).not.toContain("src/cli.ts");
  } finally { rmSync(root,{recursive:true,force:true}); }
});
