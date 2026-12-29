// Live scenes end to end: the built MCP server, the real window, the real sandbox. No agents.
//   pnpm --filter @explore/server build && node scripts/live-check.mjs      (needs the dev server on 1420; PART=1/3 for a third of it)
// Checks that the guide's examples run as written, that broken scenes are refused with a reason
// the author can act on, and that a scene can't reach the window, the network or a frozen loop.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { needServer, openPage, sleep } from "./lib/browser.mjs";

const ROOT = new URL("../", import.meta.url).pathname;
const { Client } = await import(createRequire(join(ROOT, "server/package.json")).resolve("@modelcontextprotocol/sdk/client/index.js"));
const { StdioClientTransport } = await import(createRequire(join(ROOT, "server/package.json")).resolve("@modelcontextprotocol/sdk/client/stdio.js"));
const { seats } = await import("../server/test/seats.mjs");
await needServer(1420);
const shots = join(ROOT, ".coverage/live-check");
mkdirSync(shots, { recursive: true });
const home = mkdtempSync(join(tmpdir(), "exa-live-"));
const env = { ...process.env, EXPLORE_HOME: home };
const hub = spawn(process.execPath, [join(ROOT, "server/scripts/hub.mjs")], { env });
let page;
const client = new Client({ name: "live-check", version: "1" });
try {
  const url = await new Promise((done) => hub.stdout.on("data", (d) => { const m = /open: (\S+)/.exec(String(d)); if (m) done(m[1]); }));
  page = await openPage(`http://localhost:1420/${new URL(url).search}&embed`, { width: 880, height: 620, scale: 1 });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, "server/dist/server.mjs")], env }));
  const call = async (name, args) => {
    const r = await client.callTool({ name, arguments: args });
    return { error: !!r.isError, text: r.content.map((c) => c.text ?? "").join("\n"), first: r.content[0]?.text ?? "" };
  };
  const guide = async (component) => JSON.parse((await call("list_kits", { component })).text);
  const lesson = () => call("open_lesson", { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], title: "Live check", topic: "Checking live scenes", plan: ["One", "Two"] });
  const shoot = async (name) => writeFileSync(join(shots, name + ".png"), await page.screenshot());
  const click = async (label, fromRight = false) => {
    // The buttons sit right under the picture, which is centred in what room there is.
    const at = await page.evaluate(`(() => { const e = document.querySelector('.scene iframe'), f = e.getBoundingClientRect(); const ratio = Number(/aspect-ratio:([\\d.]+)/.exec(e.srcdoc)[1]); return { x: f.x, w: f.width, y: f.y + (f.height + Math.min(f.height, f.width / ratio + 43)) / 2 }; })()`);
    if (fromRight) at.x += at.w - 120;
    page.mouse("mouseMoved", at.x + 60, at.y - 22);
    await page.mouse("mousePressed", at.x + 60, at.y - 22);
    await page.mouse("mouseReleased", at.x + 60, at.y - 22);
    return label;
  };

  let r;
  const colour = async (text, code) => { await lesson(); const out = await call("write_step", { step: "s1", text, live: { code } }); assert(!out.error, out.text); return out.text; };
  // Each part stands alone: PART=1/3 runs every third, so three can run at once.
  const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
  let at = 0;
  const mine = () => at++ % parts === part - 1;

  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", ...seats });
  assert(!r.error, r.text);
  assert.match(r.text, /8 had to turn back/, "the check presses buttons and reports what the scene says");
  await sleep(1500);
  await shoot("example");
  await click("Send");
  await sleep(1600);
  await shoot("example-sent");
  assert.equal(await page.evaluate("exa.current.left"), 8, "a pressed button's number reaches the lesson");
  // A fix is an edit, not the code again.
  r = await call("write_step", { step: "s1", revise: true, text: "Press **Send**.", live: { edits: [{ old: "Everyone got in", new: "All in" }] } });
  assert(!r.error, r.text);
  console.log("ok  guide example, button, edit");
  }

  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Pick a speed, then press **Launch**.", live: { code: (await guide("Live.orbit")).example, vary: { speed: { value: 5, min: 0, max: 10, label: "Sideways speed", format: "0.0 km/s" } } } });
  assert(!r.error, r.text);
  await sleep(1200);
  await click("Launch");
  await sleep(1500);
  await shoot("orbit");
  console.log("ok  orbit\n" + JSON.parse(r.text.split("\n")[0].startsWith("{") ? r.first : "{}").said?.join("\n"));
  }

  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Tilt the wing. A simplified slice of a wing in a steady wind.", live: { code: (await guide("Live.fluid")).example, vary: { angle: { value: 8, min: -4, max: 22, label: "Wing angle", format: "0°" } }, measure: { lift: { label: "Lift", format: "0.0" } } } });
  assert(!r.error, r.text);
  await sleep(2500);
  await shoot("fluid");
  const lift = await page.evaluate("exa.current.lift");
  assert(lift > 1, `a tilted wing lifts: ${lift}`);
  console.log("ok  fluid, lift " + lift.toFixed(1) + "\n" + JSON.parse(r.text.split("\n")[0].startsWith("{") ? r.first : "{}").said?.join("\n"));
  }

  // Water pushed by hand: dragged through, and by a thing dragged through it.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Stir the tank, or drag the ball.", live: { measure: { fast: { label: "Fastest", format: "0" }, ink: { label: "Riders", format: "0" } }, code: `const f = exa.fluid({ show: "dots", stir: true, fill: "surface" });
const ball = f.body({ r: 26, x: 380, y: 110, fill: "orange" }); ball.drag((x, y) => ball.set({ x, y }));
const leaves = [80, 160, 240].map((x) => exa.circle({ x, y: 320, r: 6, fill: "green" })); f.carry(leaves);
let top = 0; exa.loop(() => { top = Math.max(top * 0.995, ...[120, 200, 280, 380].map((x) => Math.max(f.at(x, 300).speed, f.at(x, 160).speed))); exa.out({ fast: top, ink: leaves.reduce((n, l) => n + Math.abs(l.props.y - 320), 0) }); });` } });
  assert(!r.error, r.text);
  await sleep(1200);
  {
    const at = await page.evaluate(`(() => { const f = document.querySelector('.scene iframe').getBoundingClientRect(); return { x: f.x, y: f.y, w: f.width, h: f.height }; })()`);
    const k = Math.min(at.w / 500, at.h / 400);
    const spot = (x, y) => [at.x + (at.w - 500 * k) / 2 + x * k, at.y + (at.h - 400 * k) / 2 + y * k];
    const drag = async (from, to) => {
      await page.mouse("mouseMoved", ...spot(...from));
      await page.mouse("mousePressed", ...spot(...from));
      for (let i = 1; i <= 14; i++) { await page.mouse("mouseMoved", ...spot(from[0] + ((to[0] - from[0]) * i) / 14, from[1] + ((to[1] - from[1]) * i) / 14), { buttons: 1 }); await sleep(16); }
      await page.mouse("mouseReleased", ...spot(...to));
    };
    assert(await page.evaluate("exa.current.fast") < 5, "still water stays still");
    await drag([60, 300], [330, 300]);
    await sleep(250);
    const stirred = await page.evaluate("exa.current.fast");
    assert(stirred > 40, `dragging through the water moves it: ${stirred}`);
    await sleep(3000);
    assert(await page.evaluate("exa.current.ink") > 4, "what floats goes with it");
    await drag([380, 110], [380, 250]);
    await sleep(200);
    await shoot("fluid-stirred");
    console.log(`ok  stirred water (${Math.round(stirred)} px/s)`);
  }

  await lesson();
  r = await call("write_step", { step: "s1", text: "Watch it grow.", live: { vary: { rate: { value: 0.3, min: 0, max: 1, label: "Rate" } }, code: `const g = exa.plot({ x: 46, y: 40, w: 430, h: 300, xRange: [0, 10], yRange: [0, 20], xLabel: "Days", yLabel: "People" });
const c = g.curve(x => Math.exp(exa.v.rate * x), { tone: "accent", label: "Heard it" });
g.curve(x => 1 + x, { label: "One a day", dash: true, tone: "muted" }); g.guide({ y: 15, label: "Full room" });
const d = g.dot({ x: 2, y: 5, label: "Now" }); exa.on("rate", () => c.set());` } });
  assert(!r.error, r.text);
  await sleep(1200);
  await shoot("plot");
  await page.evaluate("document.querySelector('.exa').dataset.theme = 'dark'");
  await sleep(700);
  await shoot("plot-dark");
  await page.evaluate("delete document.querySelector('.exa').dataset.theme");
  console.log("ok  plot, dark");
  }

  // The ready-made parts, together, in light and dark.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Press **Go**. Press **Missing**.", live: { code: `const names = ["You", "Baker", "Farmer"];
names.forEach((n, i) => exa.card(n, { x: 90 + i * 160, y: 60, text: i ? "kept $" + i * 12 : undefined, tone: i === 1 ? "accent" : undefined }));
exa.tag("$80", { x: 170, y: 60 }); exa.tag("Full", { x: 330, y: 60, tone: "warn" });
for (let i = 0; i < 9; i++) exa.person({ x: 40 + i * 52, y: 150, size: 24 + i * 3, fill: i === 4 ? "accent" : "muted" });
for (let i = 0; i < 9; i++) exa.car({ x: 40 + i * 52, y: 240, size: 24 + i * 2, rotate: i * 45, fill: i === 4 ? "accent" : "muted" });
exa.text("starts here", { x: 40, y: 320 }); exa.text("centred", { x: 250, y: 320, align: "center" }); exa.text("ends here", { x: 460, y: 320, align: "right" });
exa.probe("sum", () => 2 + 2);
exa.button("Go", () => exa.status("Went"), { primary: true });` } });
  assert(!r.error, r.text);
  assert.match(r.text, /no button reads that/, "a button the text names must exist");
  assert.match(r.text, /probe sum: .{0,3}4/);
  await sleep(1200);
  await shoot("parts");
  await page.evaluate("document.querySelector('.exa').dataset.theme = 'dark'");
  await sleep(700);
  await shoot("parts-dark");
  await page.evaluate("delete document.querySelector('.exa').dataset.theme");
  await lesson();
  r = await call("write_step", { step: "s1", text: "The fall.", live: { code: `const o = exa.orbit({ altitude: 400 }); const view = exa.orbitView(o, { label: "Station", arrows: true }); exa.button("Half a lap", () => { o.advance(3400); view.fall(600); }); view.fall(600);` } });
  assert(!r.error, r.text);
  await sleep(1200);
  await shoot("fall");
  assert.doesNotMatch(r.text, /overlap/);
  await click("Go");
  await sleep(500);
  await shoot("fall-later");
  console.log("ok  parts, probe, missing button, fall");
  }

  // A slider that does nothing is called out; one that matters at the next press isn't.
  if (mine()) {
  const idle = async (press) => { await lesson(); return (await call("write_step", { step: "s1", text: "Look.", live: { vary: { speed: { value: 4, min: 0, max: 9, label: "Speed" } }, code: `exa.circle({x:250,y:200,r:150}); exa.on("speed", () => {}); exa.button("Go", () => { ${press} });` } })).text; };
  assert.match(await idle("exa.status('Went')"), /Left .*speed.* out of this step/);
  assert.doesNotMatch(await idle("exa.status('Went at ' + exa.v.speed)"), /changes nothing|Left /);
  console.log("ok  idle slider");
  }

  // What the scene measured is still on show when the next step opens.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "One.", live: { measure: { size: { label: "Size" } }, code: "exa.circle({x:250,y:200,r:150}); exa.out({size: 7});" } });
  r = await call("write_step", { step: "s2", text: "Two.", readouts: [{ label: "Size", of: "size" }] });
  assert(!r.error, r.text);
  await sleep(700);
  await call("go_to_step", { step: "s2" });
  await sleep(900);
  assert.equal(await page.evaluate("exa.empty.includes('size') ? 'empty' : exa.current.size"), 7, "a readout is empty when a step opens");
  console.log("ok  readouts carry over");
  }

  // A share reported to a percent readout would show 0%.
  if (mine()) {
  const share = async (out) => { await lesson(); return (await call("write_step", { step: "s1", text: "Odds.", live: { measure: { odds: { label: "Odds", format: "0%" } }, code: `exa.circle({x:250,y:200,r:150}); exa.out({odds: ${out}});` } })).text; };
  assert.match(await share("0.41"), /odds is a share/);
  assert.doesNotMatch(await share("41.3"), /is a share/);
  console.log("ok  percent readout");
  }

  // Something parked on a name is called out; something passing over it isn't.
  if (mine()) {
  const over = async (code) => { await lesson(); return (await call("write_step", { step: "s1", text: "Look.", live: { code: `exa.rect({x:20,y:20,w:460,h:360,fill:"surface"}); exa.text("Grocer",{x:250,y:200,align:"center"}); const c = exa.circle({x:60,y:200,r:18,fill:"accent"}); ${code}` } })).text; };
  assert.match(await over("c.set({x:250});"), /drawn over .{0,2}Grocer/);
  assert.match(await over("exa.button('Go', () => exa.tween(1, k => c.set({x: 60 + 190*k})));"), /keeps covering .{0,2}Grocer/);
  assert.doesNotMatch(await over("exa.button('Go', () => exa.tween(1.4, k => c.set({x: 60 + 380*k})));"), /covering|drawn over/);
  // A panel over everything hides an earlier scene on purpose.
  assert.doesNotMatch(await over("exa.rect({x:0,y:0,w:500,h:400,fill:'panel'}); exa.text('Farmer',{x:250,y:200,align:'center'});"), /drawn over|overlap/);
  console.log("ok  covered labels");
  }

  // A question about what will happen: the button waits for the answer, and the check has seen the reveal.
  if (mine()) {
  const ask = async (task, more = "") => { await lesson(); return call("write_step", { step: "s1", text: "Look.", task, live: { vary: { off: { value: 0, min: 0, max: 1, hidden: true } }, code: `const c = exa.circle({x:250,y:200,r:120,fill:"accentSoft"}); exa.button("Cut it", () => c.set({r: 40})); ${more}` } }); };
  const options = [{ label: "It shrinks", correct: true }, { label: "It stays" }];
  r = await ask({ type: "choice", prompt: "What will happen?", options });
  assert.match(r.text, /see the answer before choosing/);
  r = await ask({ type: "predict", prompt: "What will happen?", options, reveal: [{ do: "set", values: { off: 1 } }] });
  assert.match(r.text, /Nothing in the picture changes at the reveal/);
  r = await ask({ type: "predict", prompt: "What will happen?", options, reveal: [{ do: "set", values: { off: 1 } }] }, "exa.guess(n => c.set({opacity: n ? 0.6 : 1})); exa.on('off', v => { if (v) { c.set({r: 60}); exa.out({small: 1}); } });");
  assert(!r.error && !/"fix"/.test(r.text), r.text);
  await sleep(1200);
  await shoot("predict-waiting");
  const did = () => page.evaluate("exa.workspace.activity.some((a) => /Cut it/.test(a.summary))");
  await click("Cut it");
  await sleep(400);
  assert.equal(await did(), false, "a button gave the prediction away");
  await page.evaluate("[...document.querySelectorAll('button')].find((b) => /It shrinks/.test(b.textContent)).click()");
  await sleep(300);
  await page.evaluate("[...document.querySelectorAll('button')].find((b) => /lock|check|predict/i.test(b.textContent) && !b.disabled).click()");
  await sleep(1200);
  await shoot("predict-revealed");
  await click("Cut it");
  await sleep(400);
  assert.equal(await did(), true, "the button comes back once they've answered");
  console.log("ok  prediction holds the buttons");
  }

  // Payoffs: an answer given mid-walkthrough still plays out, a demonstration never meets the learner's goal,
  // a note written for the moment isn't hidden by "That's it", and nothing is left over from the step before.
  if (mine()) {
  await lesson();
  const dot = "const c = exa.circle({x:250,y:200,r:120,fill:'accentSoft'});";
  r = await call("write_step", { step: "s1", text: "Look.", task: { type: "predict", prompt: "What will happen?", options: [{ label: "It shrinks", correct: true }, { label: "It stays" }], reveal: [{ do: "set", values: { off: 1 } }] }, live: { vary: { off: { value: 0, min: 0, max: 1, hidden: true } }, measure: { small: { label: "Small" } }, code: `${dot} let busy = true; exa.guess(n => c.set({opacity: n ? 0.6 : 1}));
exa.on("off", v => { if (busy || !v) return; c.set({r: 60}); exa.out({small: 1}); }); exa.out({small: 0});
exa.walk([{say:"First.",seconds:20,draw:k=>c.set({r:120-k})}], {reset:()=>{busy=true;c.set({r:120});}, done:()=>{busy=false;}});` } });
  assert(!r.error, r.text);
  await sleep(1500);
  await page.evaluate("[...document.querySelectorAll('button')].find((b) => /It shrinks/.test(b.textContent)).click()");
  await sleep(300);
  await page.evaluate("[...document.querySelectorAll('button')].find((b) => /lock|check|predict/i.test(b.textContent) && !b.disabled).click()");
  await sleep(1500);
  assert.equal(await page.evaluate("exa.current.small"), 1, "the reveal was lost on a walkthrough still playing");

  await lesson();
  const goal = { type: "goal", prompt: "Make it small.", when: "tiny >= 1" };
  const sized = (at) => ({ vary: { r: { value: at, min: 20, max: 150, label: "Size" } }, measure: { tiny: { label: "Tiny" } }, code: `${dot} const tell = () => exa.out({tiny: exa.v.r < 40 ? 1 : 0}); exa.on("r", r => { c.set({r}); tell(); });
exa.walk([{say:"It can shrink.",seconds:0.6,draw:k=>{c.set({r:120-100*k}); exa.out({tiny: k >= 1 ? 1 : 0});}}], {reset:()=>c.set({r:120}), done:()=>exa.out({tiny: 1})});` });
  r = await call("write_step", { step: "s1", text: "Look.", task: goal, notes: [{ when: "tiny >= 1", text: "Small enough to slip through." }], live: sized(120) });
  assert.match(r.text, /already met as the picture opens/);
  await sleep(1800);
  await click("Try it", true);
  await sleep(600);
  assert.equal(await page.evaluate("!!exa.workspace.tasks.s1?.done"), false, "the demonstration met the learner's goal");
  await page.evaluate("exa.setValue('r', 100, true)"); await sleep(400);
  await page.evaluate("exa.setValue('r', 30, true)"); await sleep(600);
  assert.equal(await page.evaluate("!!exa.workspace.tasks.s1?.done"), true, "the learner's own move didn't count");
  assert.match(await page.evaluate("document.querySelector('[data-slot] [aria-live]').textContent"), /slip through/);
  r = await call("write_step", { step: "s2", text: "Next.", readouts: [{ label: "Tiny", of: "tiny" }], live: { code: "exa.circle({x:250,y:200,r:150,fill:'ok'}); exa.button('Go', () => exa.status('Gone'));" } });
  assert.match(r.text, /never reports it/);
  console.log("ok  payoffs");
  }

  // Real colours, blends and glows; a stray hex and a colour only the text has are called out.
  if (mine()) {
  const swatches = `const names = ["red","orange","yellow","green","teal","blue","purple","pink","brown","grey","gold","silver","copper","skinLight","skinMid","skinDeep"];
names.forEach((n, i) => exa.rect({x: 14 + (i % 8) * 60, y: 14 + Math.floor(i / 8) * 60, w: 52, h: 52, r: 10, fill: n}));
exa.rect({x: 14, y: 140, w: 472, h: 50, fill: Array.from({length: 24}, (_, i) => exa.light(390 + i * 15))});
for (let i = 0; i <= 10; i++) exa.circle({x: 34 + i * 43, y: 225, r: 18, fill: exa.mix("cold", "hot", i / 10)});
exa.rect({x: 14, y: 260, w: 220, h: 126, fill: exa.down("blue", "surface")}); exa.glow({x: 120, y: 320, r: 50, fill: "yellow"}); exa.circle({x: 120, y: 320, r: 16, fill: "yellow"});
exa.path({points: [[260, 330], [310, 280], [360, 370], [410, 280], [470, 340]], smooth: true, tone: "accent", width: 4}); exa.path({points: [[290,350],[330,370],[300,385]], closed: true, smooth: true, fill: exa.hsl(28, 90, 55)});`;
  assert.doesNotMatch(await colour("The red, orange, green, blue and purple blocks.", swatches), /isn't an Explore Anything colour|but nothing/);
  await sleep(1200);
  await shoot("colours");
  await page.evaluate("document.querySelector('.exa').dataset.theme = 'dark'");
  await sleep(700);
  await shoot("colours-dark");
  await page.evaluate("delete document.querySelector('.exa').dataset.theme");
  assert.match(await colour("The orange dots.", "exa.circle({x:250,y:200,r:150,fill:'red'});"), /text says orange, but nothing orange/);
  assert.match(await colour("The dot.", "exa.circle({x:250,y:200,r:150,fill:'#ff8800'});"), /fix.*isn't an Explore Anything colour/s);
  assert.match(await colour("The leaf.", "const l = exa.path({points:[[0,0],[200,40],[120,200]],closed:true,fill:'green'}); l.set({x:150,y:80});"), /fix.*given x or y/s);
  console.log("ok  colours");
  }

  // Solid things are shaded from their one colour; pale words on a dark drawing have no pale halo.
  if (mine()) {
  const body = await colour("The red ball and the brown box at night.", "exa.rect({x:20,y:20,w:460,h:360,fill:exa.rgb(15,18,40)}); const b = exa.circle({x:150,y:200,r:90,fill:'red',solid:true}); b.set({fill:'red'}); exa.rect({x:280,y:120,w:160,h:160,fill:'brown',solid:true}); exa.text('Night sky',{x:250,y:50,size:22,tone:exa.rgb(240,240,250),align:'center'});");
  assert.doesNotMatch(body, /"fix"/, body);
  await sleep(1200);
  await shoot("solid");
  console.log("ok  solid things and night labels");
  }

  // "ink" turns pale at night: words on an ink label then go dark, and ink eyes on a solid thing stay dark.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Look at the ball.", live: { code: "exa.circle({x:250,y:220,r:120,fill:'orange',solid:true}); const eye = exa.circle({x:210,y:190,r:16,fill:'ink'}); const tag = exa.tag('Bet', {x:250,y:50,tone:'ink'}); const dark = (el) => /oklch\\(0\\.25/.test(el.style.fill) ? 1 : 0; exa.loop(() => exa.out({eye: dark(eye.el), words: dark(tag.el.querySelector('text'))}));", measure: { eye: { label: "Eye", format: "0" }, words: { label: "Words", format: "0" } } } });
  assert(!r.error, r.text);
  const inks = () => page.evaluate("[exa.current.eye, exa.current.words].join()");
  await sleep(1200);
  assert.equal(await inks(), "1,0", "by day: a dark eye, white words on the dark label");
  await page.evaluate("document.querySelector('.exa').dataset.theme = 'dark'");
  await sleep(700);
  await shoot("ink-dark");
  assert.equal(await inks(), "1,1", "at night: the eye still dark, dark words on the pale label");
  await page.evaluate("delete document.querySelector('.exa').dataset.theme");
  console.log("ok  ink in light and dark");
  }

  // Something hidden moving is not the picture changing.
  if (mine()) {
  const dead = await (async () => { await lesson(); return call("write_step", { step: "s1", text: "Watch.", live: { code: "exa.rect({x:40,y:40,w:420,h:320,fill:'blue'}); const c = exa.circle({x:250,y:200,r:50}); c.show(false); exa.on('far', far => c.set({x: far}));", vary: { far: { value: 100, min: 50, max: 300, label: "Distance" } } } }); })();
  assert.match(dead.text, /Left .*far.* out of this step/, dead.text);
  console.log("ok  a slider that changes nothing");
  }

  // A loop that plays a slider lets go of it once the learner takes it, and has it back after a press.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Press **Play it again**.", live: { code: "let on = true, at = 0; const c = exa.circle({x:250,y:200,r:150,fill:'blue'}); exa.on('time', v => c.set({x:200+v})); exa.button('Play it again', () => { on = true; at = 0; }, {primary:true}); exa.loop(dt => { if (on) { at = (at + dt*10) % 100; exa.set('time', at); } });", vary: { time: { value: 0, min: 0, max: 100, label: "Time" } } } });
  assert(!r.error, r.text);
  await sleep(1500);
  const time = () => page.evaluate("exa.current.time");
  const [t1, , t2] = [await time(), await sleep(500), await time()];
  assert(t2 > t1, "a loop plays its slider");
  const bar = await page.evaluate("(() => { const b = document.querySelector('[role=slider]').getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; })()");
  for (const [kind, k] of [["mousePressed", 0.7], ["mouseMoved", 0.8], ["mouseMoved", 0.9], ["mouseReleased", 0.9]]) { await page.mouse(kind, bar.x + bar.w * k, bar.y); await sleep(120); }
  await sleep(700);
  const kept = await time();
  assert(Math.abs(kept - 90) < 4, `the learner's slider was moved to ${kept}`);
  await click("Play it again");
  await sleep(900);
  assert((await time()) < 40, "Play has the slider back");
  console.log("ok  a slider the learner takes is theirs");
  }

  // A run that a slider starts over waits at its start until they let go; a wheel a slider speeds up turns on.
  if (mine()) {
  const ride = (code) => call("write_step", { step: "s1", text: "Move **Speed**.", live: { code, vary: { speed: { value: 50, min: 10, max: 100, label: "Speed" } }, measure: { at: { label: "At", format: "0" }, back: { label: "Starts", format: "0" } } } });
  const during = async () => {
    const b = await page.evaluate("(() => { const b = document.querySelector('[role=slider]').getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; })()");
    const seen = [];
    await page.mouse("mousePressed", b.x + b.w * 0.5, b.y);
    for (let k = 0.5; k < 0.8; k += 0.02) { await page.mouse("mouseMoved", b.x + b.w * k, b.y); await sleep(40); }
    for (let i = 0; i < 4; i++) { await sleep(130); seen.push(await page.evaluate("exa.current.at")); }
    await page.mouse("mouseReleased", b.x + b.w * 0.8, b.y);
    await sleep(700);
    return [Math.min(...seen), Math.max(...seen), await page.evaluate("exa.current.at")];
  };
  await lesson();
  r = await ride("let x = 0; const c = exa.circle({x:50,y:200,r:40,fill:'blue'}); const reset = () => { x = 0; c.set({x:50}); exa.out({at:0, back:exa.v.speed}); }; exa.on('speed', reset); exa.loop(dt => { x += dt*exa.v.speed; c.set({x:50+x%400}); exa.out({at:x}); });");
  assert(!r.error, r.text);
  await sleep(1200);
  const [, waits, runs] = await during();
  assert(waits < 5 && runs > 15, `a restarting run got to ${waits} while held, ${runs} after`);
  await lesson();
  r = await ride("let a = 0; const g = exa.group({x:250,y:200}); exa.rect({in:g,x:-100,y:-20,w:200,h:40,fill:'blue'}); const c = exa.circle({x:250,y:60,r:20,fill:'red'}); const draw = () => { g.set({x:250,y:200,rotate:a}); c.set({r:10+exa.v.speed/5}); }; exa.on('speed', draw); exa.loop(dt => { a += dt*exa.v.speed; draw(); exa.out({at:a, back:0}); });");
  assert(!r.error, r.text);
  await sleep(1200);
  const [low, high] = await during();
  assert(high - low > 10, `a turning wheel stopped while its slider was held (${low} to ${high})`);
  console.log("ok  a restart waits for the slider, a wheel doesn't");
  }

  // Held controls: on screen, from the arrow keys without clicking the picture, and let go of when the window is left.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Hold **Forward** to drive the car, and steer as it rolls.", live: { code: "const pad = exa.pad({left:'Steer left', right:'Steer right', up:'Forward', down:'Reverse'}); const car = exa.car({x:250,y:200,size:120,fill:'blue'}); const p = {x:250,y:200,a:0,v:0}; let went = 0; exa.loop(dt => { went += p.v*dt; p.v += (pad.y*90 - p.v)*dt*4; p.a += pad.x*p.v*dt; p.x = exa.clamp(p.x + Math.cos(p.a*Math.PI/180)*p.v*dt, 70, 430); p.y = exa.clamp(p.y + Math.sin(p.a*Math.PI/180)*p.v*dt, 70, 330); car.set({x:p.x,y:p.y,rotate:p.a}); exa.out({went, turn:p.a}); }); exa.button('Start again', () => Object.assign(p, {x:250,y:200,a:0,v:0}));", measure: { went: { label: "Driven", format: "0" }, turn: { label: "Turned", format: "0" } } } });
  assert(!r.error, r.text);
  assert.doesNotMatch(r.text, /"fix"/, r.text);
  await sleep(1200);
  const keyed = (type, code) => page.evaluate(`void document.body.dispatchEvent(new KeyboardEvent("${type}", { code: "${code}", key: "${code}", bubbles: true, cancelable: true }))`);
  const place = () => page.evaluate("({ went: exa.current.went, turn: exa.current.turn })");
  await keyed("keydown", "ArrowUp");
  await keyed("keydown", "KeyD");
  await sleep(900);
  await shoot("pad-held");
  await page.evaluate("void window.dispatchEvent(new Event('blur'))");
  await sleep(1500);
  const [drove, , rests] = [await place(), await sleep(500), await place()];
  assert(drove.went > 20 && drove.turn > 15, `the arrow keys drove to ${JSON.stringify(drove)}`);
  assert(Math.abs(rests.went - drove.went) < 1, "the car stops once the keys are let go");
  const pads = await page.evaluate("(() => { const r = document.querySelector('.scene iframe').getBoundingClientRect(); return { x: r.right - 45, y: r.bottom - 26 }; })()");
  await page.mouse("mousePressed", pads.x, pads.y);
  await sleep(700);
  await page.mouse("mouseReleased", pads.x, pads.y);
  assert((await place()).went > drove.went + 10, "holding Forward on screen drives");
  await lesson();
  r = await call("write_step", { step: "s1", text: "Look.", live: { code: "exa.pad({left:'Steer left', right:'Steer right'}); exa.circle({x:250,y:200,r:150,fill:'blue'}); for (const n of ['A','B','C','D']) exa.button(n, () => exa.status(n));" } });
  assert.match(r.text, /Holding \\?"Steer left\\?" or \\?"Steer right\\?" changes nothing/, r.text);
  assert.match(r.text, /4 buttons in a row/, r.text);
  console.log("ok  held controls and arrow keys");
  }

  // A whole number arrives whole: the picture never sees what's between two of them.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Change **Your secret**.", live: { code: "let odd = 0, seen = 0; const c = exa.circle({x:250,y:200,r:140,fill:'blue'}); const t = exa.text('',{x:250,y:200,size:28,align:'center'}); exa.on('a', a => { seen++; if (a % 1) odd++; c.set({r:100+a*3}); t.set({text:a}); exa.out({odd, seen}); });", vary: { a: { value: 4, min: 2, max: 21, step: 1, label: "Your secret" } }, measure: { odd: { label: "Odd", format: "0" }, seen: { label: "Seen", format: "0" } } } });
  assert(!r.error, r.text);
  await sleep(1200);
  const rail = await page.evaluate("(() => { const b = document.querySelector('[role=slider]').getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; })()");
  await page.mouse("mousePressed", rail.x + rail.w * 0.3, rail.y);
  for (const k of [0.4, 0.5, 0.6, 0.7]) { await page.mouse("mouseMoved", rail.x + rail.w * k, rail.y); await sleep(90); }
  await page.mouse("mouseReleased", rail.x + rail.w * 0.7, rail.y);
  await sleep(600);
  const whole = await page.evaluate("({ odd: exa.current.odd, seen: exa.current.seen })");
  assert(whole.odd === 0 && whole.seen >= 4 && whole.seen <= 7, `between whole numbers: ${JSON.stringify(whole)}`);
  console.log("ok  whole numbers arrive whole");
  }

  // Fixing a later step's code keeps the stage that step set.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "One.", live: { code: "const c = exa.circle({x:250,y:200,r:150,fill:'blue'}); exa.on('stage', s => { c.set({fill: s === 2 ? 'red' : 'blue'}); exa.out({at: s}); });", vary: { stage: { value: 1, min: 1, max: 2, hidden: true } }, measure: { at: { label: "At", format: "0" } } } });
  assert(!r.error, r.text);
  r = await call("write_step", { step: "s2", text: "Two.", changes: [{ do: "set", values: { stage: 2 } }] });
  assert(!r.error, r.text);
  r = await call("write_step", { step: "s2", revise: true, text: "Two, fixed.", live: { edits: [{ old: "'red'", new: "'green'" }] } });
  assert(!r.error, r.text);
  assert.doesNotMatch(r.text, /same picture/, r.text);
  await page.evaluate("void exa.handle({ op: 'go_to_step', workspace: exa.workspace.id, step: 's2' })");
  await sleep(1500);
  assert.equal(await page.evaluate("exa.current.at"), 2, "a fixed step still opens on its own stage");
  console.log("ok  a fixed step keeps its stage");
  }

  // Pressing Continue in the middle of a walkthrough ends it there; going back offers it again.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "One.", live: { code: "let n = 0; const c = exa.circle({x:250,y:200,r:60,fill:'blue'}); exa.out({drawn:0}); exa.on('stage', s => { if (s === 1) exa.walk([{say:'It grows.', seconds:5, draw:k=>{c.set({r:60+60*k}); exa.out({drawn:++n});}}, {say:'It moves.', seconds:5, draw:k=>{c.set({x:250+100*k}); exa.out({drawn:++n});}}], {reset:()=>c.set({r:60,x:250}), done:()=>exa.status('Tap it.')}); else c.set({fill:'red'}); });", vary: { stage: { value: 1, min: 1, max: 2, hidden: true } }, measure: { drawn: { label: "Drawn", format: "0" } } } });
  assert(!r.error, r.text);
  r = await call("write_step", { step: "s2", text: "Now it is red.", changes: [{ do: "set", values: { stage: 2 } }] });
  assert(!r.error, r.text);
  const go = async (to) => { await page.evaluate(`void exa.handle({ op: 'go_to_step', workspace: exa.workspace.id, step: '${to}' })`); await sleep(1200); };
  await go("s1"); await shoot("walk-one"); await go("s2"); await shoot("walk-two");
  const moving = async () => { const was = await page.evaluate("exa.current.drawn"); await sleep(700); return await page.evaluate("exa.current.drawn") !== was; };
  assert(!await moving(), "a walkthrough carried on into the next step");
  await go("s1");
  assert(await moving(), "going back to a step didn't play its walkthrough");
  console.log("ok  a walkthrough stays in its step");
  }

  // Art drawn over something to tap doesn't swallow the tap.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Tap the server.", live: { code: "let n = 0; exa.rect({x:120,y:80,w:260,h:240,fill:'accentSoft'}).click(() => { n++; exa.out({taps:n}); exa.status('Tapped'); }); exa.rect({x:170,y:120,w:160,h:160,fill:'grey',solid:true}); exa.out({taps:0});", measure: { taps: { label: "Taps", format: "0" } } } });
  assert(!r.error, r.text);
  await sleep(1200);
  const mid = await page.evaluate("(() => { const r = document.querySelector('.scene iframe').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
  await page.mouse("mousePressed", mid.x, mid.y);
  await page.mouse("mouseReleased", mid.x, mid.y);
  await sleep(500);
  assert.equal(await page.evaluate("exa.current.taps"), 1, "a tap on art over a target reaches the target");
  console.log("ok  taps go through what's only drawn");
  }

  // Letters from the learner's keyboard reach a scene that asks for them, and a frame round something doesn't hide it.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Type a letter.", live: { code: "let n = 0; exa.circle({x:250,y:200,r:30,fill:'red',solid:true}).click(() => exa.out({seen:1})); exa.rect({x:200,y:150,w:100,h:100,stroke:'accent'}); exa.typing(k => { n = n*100 + k.charCodeAt(0); exa.out({typed:n}); exa.status('You typed ' + k); });", measure: { typed: { label: "Typed", format: "0" }, seen: { label: "Seen", format: "0" } } } });
  assert(!r.error, r.text);
  await sleep(1200);
  await page.evaluate("for (const key of ['h','i']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))");
  await sleep(400);
  assert.equal(await page.evaluate("exa.current.typed"), 7273, "typed letters reach the scene");
  const ring = await page.evaluate("(() => { const r = document.querySelector('.scene iframe').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
  await page.mouse("mousePressed", ring.x, ring.y);
  await page.mouse("mouseReleased", ring.x, ring.y);
  await sleep(400);
  assert.equal(await page.evaluate("exa.current.seen"), 1, "a frame round something leaves it reachable");
  await shoot("typing");
  console.log("ok  typing, and a frame that hides nothing");
  }

  // Told to watch a walkthrough that doesn't play: said to the author.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Watch the ball fall.", live: { code: "const b = exa.circle({x:250,y:80,r:30}); exa.button('Go', () => exa.walk([{ say: 'It falls.', draw: k => b.set({y:80+220*k}) }], { reset: () => b.set({y:80}) }));" } });
  assert.match(r.text, /says to watch/);
  console.log("ok  a walkthrough that never plays is called out");
  }

  // It has played: the next key or tap is the learner's, without pressing "Try it" first. Nothing to do after it is said.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Type a letter.", live: { code: "const c = exa.circle({x:60,y:200,r:60,fill:'ink'}); exa.typing(k => exa.out({key: k.charCodeAt(0)})); c.click(() => exa.out({taps:1})); exa.walk([{ say: 'It moves.', seconds: 0.5, draw: k => c.set({x: 60 + 190*k}) }], { reset: () => c.set({x:60}) });", measure: { key: { label: "Key", format: "0" }, taps: { label: "Taps", format: "0" } } } });
  assert(!r.error, r.text);
  await sleep(600);
  await page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', bubbles: true, cancelable: true }))");
  await sleep(500);
  assert.equal(await page.evaluate("exa.current.key"), 81, "a letter typed during a walkthrough counts");
  await page.evaluate("document.querySelector('.exa').dataset.theme = 'dark'");
  await sleep(500);
  await shoot("ink-night");
  await lesson();
  r = await call("open_lesson", { answer: "It rolls because it is pushed.", facts: ["A push moves it"], play: ["Press send; expects one to arrive; none do"], objections: ["Friction"], title: "Idle", topic: "Checks", form: "explainer", plan: ["It rolls"] });
  r = await call("write_step", { step: "s1", text: "It rolls when pushed.", live: { code: "const c = exa.circle({x:60,y:200,r:60}); exa.walk([{ say: 'It moves.', draw: k => c.set({x: 60 + 190*k}) }], { reset: () => c.set({x:60}) });" } });
  assert.match(r.text, /nothing to do/i);
  console.log("ok  a played walkthrough gives way, and one with nothing after it is called out");
  }

  // While a walkthrough plays, sliders and numbers that would contradict it stay out of sight.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Look.", readouts: [{ label: "Day", of: "day" }], live: { vary: { day: { value: 28, min: 0, max: 28, label: "Days" } }, code: "const c = exa.circle({x:60,y:200,r:30}); exa.on('day', d => c.set({x: 60 + 13*d})); exa.walk([{ say: 'Day 0.', draw: () => c.set({x:60}) }, { say: 'Then it moves.', draw: k => c.set({x: 60 + 364*k}) }], { reset: () => c.set({x:60}), done: () => {} });" } });
  assert(!r.error, r.text);
  const seenNow = (sel) => page.evaluate(`getComputedStyle(document.querySelector('${sel}')).visibility`);
  await sleep(1500);
  assert.equal(await seenNow(".control"), "hidden", "a slider shows its own setting beside a walkthrough of another");
  assert.equal(await seenNow(".readouts"), "hidden");
  await shoot("walk-quiet");
  for (let i = 0; i < 20 && (await seenNow(".control")) === "hidden"; i++) { await click("Try it", true); await sleep(500); }
  assert.equal(await seenNow(".control"), "visible", "the sliders come back when it's over");
  assert.equal(await seenNow(".readouts"), "visible");
  await shoot("walk-over");
  console.log("ok  sliders wait for a walkthrough");
  }

  // Trying out a heavy next step doesn't freeze the picture they're using.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Look.", live: { code: "exa.circle({x:250,y:200,r:90,fill:'red'});" } });
  assert(!r.error, r.text);
  await page.evaluate("void (() => { let last = performance.now(); window.__gap = 0; const f = (t) => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; requestAnimationFrame(f); }; requestAnimationFrame(f); })()");
  const t1 = Date.now();
  r = await call("write_step", { step: "s2", text: "Tilt the wing. A simplified slice.", live: { code: (await guide("Live.fluid")).example, vary: { angle: { value: 8, min: -4, max: 18, label: "Tilt", format: "0°" } }, measure: { lift: { label: "Lift", format: "0.0" } } } });
  assert(!r.error, r.text);
  const gap = Math.round(await page.evaluate("window.__gap"));
  assert(gap < 700, `the window froze for ${gap} ms while a step was checked`);
  console.log(`ok  the window stays alive during a check (longest pause ${gap} ms, ${((Date.now() - t1) / 1000).toFixed(1)} s)`);
  }

  // A wrong answer on a long step brings its reason into view.
  if (mine()) {
  await lesson();
  const long = "This step says a good deal before it asks, as some have to. ".repeat(6);
  r = await call("write_step", { step: "s1", text: long, live: { code: "exa.circle({x:250,y:200,r:90,fill:'black',solid:true});" }, task: { type: "choice", prompt: "Which of these three is the right one to pick here?", options: ["One", "Two", "Three"].map((label, i) => ({ label, correct: i === 2, feedback: "Not that one, and here is the reason why, over a couple of lines so there is something to read." })) } });
  assert(!r.error, r.text);
  await sleep(1200);
  const pick = await page.evaluate("(() => { const b = [...document.querySelectorAll('.steps button')].find((e) => /One/.test(e.innerText)); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2 }; })()");
  await page.mouse("mousePressed", pick.x, pick.y);
  await page.mouse("mouseReleased", pick.x, pick.y);
  await sleep(1100);
  const cut = await page.evaluate("document.querySelector('[data-slot]').getBoundingClientRect().bottom - document.querySelector('.steps .head').getBoundingClientRect().bottom");
  assert(cut <= 1, `a wrong answer's reason is ${cut}px out of view`);
  console.log("ok  a wrong answer's reason is in view");
  }

  // A piano that plays, and is quiet until pressed.
  if (mine()) {
  const sound = await guide("Live.sound");
  await lesson();
  r = await call("write_step", { step: "s1", text: "Press **C major**.", live: { code: sound.example } });
  assert(!r.error && !/"fix"/.test(r.text), r.text);
  await sleep(1200);
  await click("C major");
  await sleep(500);
  await shoot("keyboard");
  console.log("ok  sound");
  }

  // A later step that shows nothing new is called out; one that moves the scene on isn't.
  if (mine()) {
  const second = async (stage) => { await lesson(); await call("write_step", { step: "s1", text: "One.", live: { vary: { stage: { value: 1, min: 1, max: 3, hidden: true } }, code: `exa.circle({x:250,y:200,r:150}); const t = exa.text("More",{x:250,y:200,align:"center"}); exa.on("stage", s => t.show(s === 2));` } }); return (await call("write_step", { step: "s2", text: "Two.", changes: [{ do: "set", values: { stage } }] })).text; };
  assert.doesNotMatch(await second(2), /same picture/);
  assert.match(await second(3), /same picture/);
  console.log("ok  a step that shows nothing new");
  }

  // Moved by the lesson rather than the learner, a slider still brings the scene's measurements with it.
  if (mine()) {
  await lesson();
  r = await call("write_step", { step: "s1", text: "Ratio.", live: { vary: { sun: { value: 24, min: 18, max: 36, step: 6, label: "Sun" } }, measure: { ratio: { label: "Ratio", format: "0.00" } }, code: "const c = exa.circle({x:250,y:200,r:150}); exa.on('sun', s => { c.set({r: 100 + s}); exa.out({ratio: 1 + 72 / s}); });" } });
  assert(!r.error, r.text);
  await sleep(900);
  await call("go_to_step", { step: "s1", set: { sun: 36 } });
  await sleep(1100);
  assert.equal(await page.evaluate("exa.current.ratio"), 3, "a readout kept its old number after a glide");
  console.log("ok  readouts follow a glide");
  }

  // An explainer: one wide picture and a caption.
  if (mine()) {
  r = await call("open_lesson", { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Press send; expects one to arrive; none do"], objections: ["It leaves out the details"], form: "explainer", title: "Why a kettle whistles", plan: ["The whistle", "Without the lid"] });
  assert.match(r.text, /How to make an explainer/);
  const wide = `exa.rect({x:20,y:20,w:exa.W-40,h:exa.H-40,r:16,fill:exa.down("blue","surface")}); exa.text(exa.W + " wide",{x:exa.W/2,y:200,size:22,align:"center"}); exa.button("Boil", () => exa.status("Whistling"), {primary:true});`;
  r = await call("write_step", { step: "s1", text: "Steam squeezed through two small holes sets the air ringing. Press **Boil**.", live: { code: wide } });
  assert(!r.error && !/"fix"/.test(r.text), r.text);
  r = await call("write_step", { step: "s2", text: "With no lid the steam just drifts off.", live: { id: "open", code: wide.replace("blue", "orange") } });
  assert(!r.error, r.text);
  await sleep(1400);
  await shoot("explainer");
  assert.equal(await page.evaluate("document.querySelector('.scene iframe').srcdoc.includes('0 0 800 400')"), true, "an explainer's picture is wide");
  await page.evaluate(`void exa.handle({ op: "go_to_step", workspace: exa.workspace.id, step: "s2" })`);
  await sleep(1500);
  assert.equal(await page.evaluate("document.querySelectorAll('.scene iframe').length"), 1, "a second tab's picture takes the first one's place");
  console.log("ok  explainer");
  }

  // Calling it, results that add up, live working, and reaching into a walkthrough.
  if (mine()) {
  await call("open_lesson", { answer: "It works because one thing leads to the next.", facts: ["One leads to the next"], play: ["Call each one; expects size to decide; weight for its size does"], objections: ["It leaves out the details"], form: "explainer", title: "Float or sink", plan: ["Call it", "Reach in"] });
  const code = `const water = exa.rect({x:20,y:200,w:440,h:180,r:0,fill:"cool"});
const thing = exa.rect({x:200,y:90,w:70,h:70,fill:"brown",solid:true});
const table = exa.table({x:490,y:40,w:290,columns:["Thing","kg a litre","Floats"]});
const sum = exa.sum("{0.6} kg a litre against water's {accent2:1.0}", {x:240,y:40});
const put = y => thing.set({y});
const it = (ask, fill, d) => ({ask, options:["Float","Sink"], answer: d < 1 ? "Float" : "Sink",
  begin(){ thing.set({fill}); put(90); sum.set("{?} kg a litre against water's {accent2:1.0}"); },
  async show(){ const end = d < 1 ? 200 - 70*d*0.6 : 306; await exa.tween(1, k => put(exa.lerp(90, end, k))); sum.set("{"+(d<1?"ok":"warn")+":"+d+"} kg a litre against water's {accent2:1.0}"); table.add([ask.split(".")[0], d.toFixed(1), d < 1 ? "yes" : "no"], {tone: d < 1 ? "ok" : "warn"}); },
  why: d < 1 ? "It weighs less than the same amount of water." : "It weighs more than the same amount of water."});
exa.cases([it("A block of oak. Float or sink?","brown",0.7), it("A brick. Float or sink?","red",1.9), it("A block of ice. Float or sink?","blue",0.9)], {done:({right,of}) => exa.out({right})});`;
  r = await call("write_step", { step: "s1", text: "What decides it is weight for its size.", simplified: "Oak varies from 0.6 to 0.9", live: { code, measure: { right: { label: "Right", hidden: true } } } });
  assert(!r.error, r.text);
  assert.match(r.text, /A brick/, "the check answers every case");
  await sleep(1500);
  await shoot("cases-asks");
  const press = async (text) => { const at = await page.spot(text); await page.mouse("mousePressed", at.x, at.y); await page.mouse("mouseReleased", at.x, at.y); };
  for (const [i, answer] of ["Float", "Float", "Float"].entries()) { await press(answer); await sleep(1900); if (i === 1) await shoot("cases-answered"); if (i < 2) { await press("Next one"); await sleep(300); } }
  assert.match(await page.frame("document.querySelector('#say').textContent"), /same amount of water/, "the last case keeps its reason up");
  await press("How did I do?"); await sleep(200);
  assert.match(await page.frame("document.querySelector('#say').textContent"), /2 of 3/, "then the score");
  await shoot("cases-done");
  assert.equal(await page.evaluate("exa.current.right"), 2, "two of three called right");
  r = await call("write_step", { step: "s2", text: "Pull it about.", live: { id: "b", measure: { moved: { hidden: true } }, code: `const c = exa.circle({x:400,y:200,r:60,fill:"accent"}); let moved = 0; c.drag((x,y) => { moved++; c.set({x,y}); exa.out({moved}); }); exa.out({moved});
exa.walk([{say:"It sits there.", seconds:3, draw:k => c.set({r:50+10*k})}, {say:"And there.", seconds:3, draw:k => c.set({r:60-5*k})}], {reset:() => c.set({x:400,y:200,r:50}), done:() => exa.status("Drag it")});` } });
  assert(!r.error, r.text);
  await page.evaluate(`void exa.handle({ op: "go_to_step", workspace: exa.workspace.id, step: "s2" })`);
  await sleep(1500);
  const ball = await page.spot("circle");
  await page.mouse("mousePressed", ball.x, ball.y); await page.mouse("mouseMoved", ball.x + 80, ball.y); await page.mouse("mouseReleased", ball.x + 80, ball.y);
  await sleep(600);
  assert(await page.evaluate("exa.current.moved") > 0, "reaching into a walkthrough takes hold of the thing");
  assert.equal(await page.frame("document.querySelector('#row').classList.contains('walking')"), false, "and ends it");
  await lesson();
  r = await call("write_step", { step: "s1", text: "Tap it.", live: { code: `let ready = false; const c = exa.circle({x:250,y:200,r:80,fill:"accent"}); c.click(() => { if (!ready) { ready = true; return; } exa.status("Tapped"); }); exa.circle({x:90,y:90,r:50,fill:"warn"}).click(() => exa.status("The other one"));` } });
  assert.match(r.text, /first tap on .+circle.+ seems to do nothing/, "a tap that does nothing is called out: ");
  assert.match(r.text, /The other one/, "and what each tap says comes back");
  console.log("ok  cases, a table, live working, reaching into a walkthrough");
  }

  // A check whose frame never starts says nothing about the code: the scene goes up, with a note.
  if (mine()) {
  await lesson();
  await page.evaluate(`(() => { const real = Element.prototype.append; window.__append = real; Element.prototype.append = function (...all) { for (const e of all) if (e?.tagName === "IFRAME" && e.getAttribute("aria-hidden")) e.srcdoc = "<p>"; return real.apply(this, all); }; })()`);
  r = await call("write_step", { step: "s1", text: "It turns.", task: { type: "goal", prompt: "Turn it.", when: "n > 1", feedback: "It turned." }, live: { measure: { n: { label: "Turns" } }, code: `let n = 0; exa.out({n}); exa.circle({x:250,y:200,r:120,fill:"accent"}).click(() => exa.out({n: ++n}));` } });
  await page.evaluate("void (Element.prototype.append = window.__append)");
  assert(!r.error, r.text);
  assert.match(r.text, /couldn't start its check/, "it says the scene wasn't tried");
  assert.doesNotMatch(r.text, /never report/, "and claims nothing it didn't see");
  await lesson();
  r = await call("write_step", { step: "s1", text: "Type anything.", live: { measure: { n: { label: "Letters" } }, code: `const t = exa.text("", {x:250,y:240,size:22,align:"center"}); exa.rect({x:20,y:20,w:460,h:360,stroke:"axis"}); exa.input({x:250,y:120,w:300,label:"Your own word",value:"kayak"}, s => { t.set({text:[...s].reverse().join("").slice(0,30)}); exa.out({n:s.length}); }); exa.input({x:250,y:310,w:160,label:"How much you owe",value:3000,min:100,max:9000}, n => exa.status("You owe $" + exa.format(n)));` } });
  assert(!r.error, r.text);
  assert.match(r.text, /typed into/, "the check types too");
  await sleep(1200);
  const into = await page.spot(".own input");
  await page.mouse("mousePressed", into.x, into.y); await page.mouse("mouseReleased", into.x, into.y);
  await page.frame(`(() => { const i = document.querySelector('.own input'); i.value = '<b>hi</b>'; i.dispatchEvent(new Event('input')); })()`);
  await sleep(400);
  assert.equal(await page.evaluate("exa.current.n"), 9, "what they type reaches the lesson");
  assert.equal(await page.frame("document.querySelectorAll('#stage b').length"), 0, "and is never markup");
  await shoot("input");
  console.log("ok  their own words and numbers");
  console.log("ok  a check that can't start doesn't blame the scene");
  }

  // Problems a check once missed: each one here so it can't come back.
  if (mine()) {
  const step = async (what, live, more = {}) => { await lesson(); const out = await call("write_step", { step: "s1", text: "Turn it and see.", live, ...more }); assert(!out.error, `${what}: ${out.text}`); return out.text; };
  const base = `exa.rect({x:20,y:20,w:460,h:360,fill:"accentSoft"});\n`;
  const amount = { vary: { amount: { value: 2, min: 0, max: 9, label: "Amount" } } };
  let out = await step("an icon", { code: base + `exa.icon("rocket",{x:250,y:200,size:120});` });
  assert.doesNotMatch(out, /no icon|Write the icon/, "icons are found and drawn");
  await sleep(600);
  assert(await page.frame("document.querySelectorAll('#stage path').length") > 0, "an icon is on the learner's screen");
  out = await step("a dead slider", { ...amount, code: base + `const c = exa.circle({x:250,y:200,r:60}); exa.loop((dt,t) => c.set({x:250 + 90*Math.sin(t)})); exa.on("amount", () => {});` }, { controls: ["amount"] });
  assert.match(out, /Left \\?"amount\\?" out/, "a slider that does nothing in a moving picture is left out");
  assert.deepEqual(await page.evaluate("[...exa.workspace.steps.s1.controls]"), [], "and the learner never sees it");
  out = await step("a live slider", { ...amount, code: base + `const c = exa.circle({x:250,y:200,r:60}); exa.loop((dt,t) => c.set({x:250 + 9*exa.v.amount*Math.sin(t)}));` }, { controls: ["amount"] });
  assert.doesNotMatch(out, /Left/, "one that works stays");
  const again = (reset) => base + `let open = false; const door = exa.rect({x:200,y:120,w:100,h:160,fill:"brown"}); const draw = () => door.set({w: open ? 20 : 100});
exa.button("Open", () => { open = true; draw(); });
exa.walk([{say:"The door is shut.", draw:() => draw()}, {say:"Nothing gets by.", draw:() => draw()}], {reset:() => {${reset}}});
exa.status("Talking over it");`;
  out = await step("a reset that forgets", { code: again("draw();") });
  assert.match(out, /Watch again/, "a walkthrough replayed over a changed picture is caught");
  await sleep(700);
  assert.equal(await page.frame("document.querySelector('#say').textContent"), "The door is shut.", "the scene doesn't talk over the walkthrough");
  out = await step("a reset that works", { code: again("open = false; draw();") });
  assert.doesNotMatch(out, /Watch again/, "and one that puts things back isn't");
  out = await step("a part that jumps", { code: base + `const c = exa.circle({x:150,y:200,r:40}); c.drag((x) => c.set({x: 480 - x}));` });
  assert.match(out, /jumps \d+ px/, "a part that leaps from under the finger is caught");
  // Dark marks on a real thing stay dark at night, but not in a slot cut through it.
  out = await step("tags over names", { code: base + `const names = ["Ana","Ben"].map((n,i) => exa.text(n,{x:250,y:110+i*120,align:"center"})); [0,1].forEach((i) => exa.figure({x:150,y:200+i*120,size:88}).click(() => { exa.tag("immune",{x:250,y:110+i*120}); exa.status("Immune"); }));` });
  assert.match(out, /drawn over|overlap/, "what a tap puts on top of a label is caught");
  await step("a big person", { code: base + `exa.figure({x:250,y:330,size:240}).click(() => exa.status("Touched"));` });
  await sleep(600);
  const legs = await page.frame("(() => { const r = document.querySelector('#stage').getBoundingClientRect(), k = r.width / 500; return JSON.stringify([r.left + 250 * k, r.top + 310 * k].map(Math.round)); })()");
  assert.match(await page.frame(`document.elementFromPoint(...${legs}).tagName`), /ellipse/, "between the legs is them too");
  // Beside each other at full size, still apart in a small window.
  await step("two buttons", { code: base + `exa.button("Steep hill, 8 km/h", () => {}, {x:140,y:100}); exa.button("Flat road, 30 km/h", () => {}, {x:330,y:100});` });
  await sleep(600);
  await page.frame("document.body.style.width = '330px'");
  await sleep(300);
  const [a, b] = JSON.parse(await page.frame("JSON.stringify([...document.querySelectorAll('#over button')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }))"));
  assert(a[1] <= b[0] && a[0] >= 0 && b[1] <= 331, `buttons meet or run off: ${a} ${b}`);
  console.log("ok  icons, dead sliders, watch again, jumping parts, buttons in a small window");
  }

  if (mine()) {
  const refused = async (what, code, reason, more = {}) => {
    await lesson();
    const out = await call("write_step", { step: "s1", text: "x", live: { code, ...more } });
    assert(out.error, `${what} should be refused: ${out.text}`);
    assert.match(out.text, reason, what);
    console.log("ok  refused:", what);
  };
  await refused("an endless loop", "exa.circle({x:9,y:9}); while (true) {}", /ran for more than/);
  await refused("a typo, with its line", "const a = 1;\nexa.circel({});", /circel.*line 2/);
  await refused("NaN at one end of a slider", "const c = exa.circle({x:50,y:50});\nexa.on('n', n => c.set({x: 100 / n * 0}));", /finite number/, { vary: { n: { value: 5, min: 0, max: 9 } } });
  await refused("a mistake behind a button", "exa.circle({x:50,y:50});\nexa.button('Go', () => nothing());", /nothing is not defined/);
  await refused("nothing drawn", "const x = 1;", /Nothing was drawn/);

  // Each prints 1 only if the sandbox let it through.
  await lesson();
  r = await call("write_step", { step: "s1", text: "Sealed.", live: { measure: { got: { label: "Got out" } }, code: `exa.text("sealed", {x:250,y:200});
let got = 0;
try { if (parent.document.body) got = 1; } catch {}
try { localStorage.getItem("a"); got = 1; } catch {}
try { if (window.__TAURI_INTERNALS__) got = 1; } catch {}
try { if (window.RTCPeerConnection || window.webkitRTCPeerConnection) got = 1; } catch {}
try { const f = document.createElement("iframe"); document.body.append(f); if (f.contentWindow.RTCPeerConnection) got = 1; } catch {}
try { await fetch("http://localhost:1420/"); got = 1; } catch {}
try { await new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = "http://localhost:1420/favicon.ico"; exa.loop(() => {}); }); got = 1; } catch {}
exa.out({ got });` } });
  assert(!r.error, r.text);
  await sleep(1500);
  assert.equal(await page.evaluate("exa.current.got"), 0, "the sandbox leaked");
  // A frame's own policy doesn't cover where the frame itself goes: the page around it has to.
  const heard = [];
  const ear = createServer((q, res) => { heard.push(q.url); res.end("x"); });
  await new Promise((done) => ear.listen(0, "127.0.0.1", done));
  const there = `http://127.0.0.1:${ear.address().port}`;
  const ways = {
    location: `location.href = "${there}/location"`,
    refresh: `document.head.insertAdjacentHTML("beforeend", '<meta http-equiv="refresh" content="0;url=${there}/refresh">')`,
    link: `{ const a = document.createElement("a"); a.href = "${there}/link"; document.body.append(a); a.click(); }`,
  };
  for (const js of Object.values(ways)) {
    await lesson();
    r = await call("write_step", { step: "s1", text: "Sealed.", live: { code: `exa.text("sealed", {x:250,y:200});` } });
    assert(!r.error, r.text);
    await sleep(500);
    await page.frame(`setTimeout(() => { ${js} }, 0), 1`);
    await sleep(700);
  }
  ear.close();
  assert.deepEqual(heard, [], "a scene left its frame");
  console.log("ok  sealed: no window, storage, app commands or network, and no way to go elsewhere");
  }
} finally {
  await client.close().catch(() => {});
  await page?.close();
  hub.kill("SIGTERM");
  rmSync(home, { recursive: true, force: true });
}
