import { expect, it } from "vitest";
import { buildStage, createWorkspace, fromDocument, toDocument, writeStep } from "../src/index.ts";
import { formatNumber } from "../src/format.ts";
import { liveIssues } from "../src/live.ts";
import { ScopeModel } from "../src/scope.ts";
import { registry, testKit } from "./fixture.ts";

const setup = () => writeStep(createWorkspace("Compare", ["First","Second"]), "s1", {
  text:"Watch the dial.", controls:["t"], changes:[
    {do:"define",values:{t:{value:8,min:2,max:8,play:{}},air:{value:1,min:0,max:1}}},
    {do:"add",items:[{kind:"test.dial",id:"dial",state:{value:{"=":"t + air"}}}]}
  ]
},registry).workspace;

it("compiles a second trial into a portable reset without changing the first", () => {
  const first = setup();
  const second = writeStep(first,"s2",{
    text:"Now compare without air.",run:"t",changes:[{do:"set",values:{air:0}}],
    task:{type:"goal",prompt:"Watch the full run.",when:"t >= 8"}
  },registry);
  expect(second.step.controls).toEqual(["t"]);
  expect(second.step).not.toHaveProperty("run");
  const restored = fromDocument(JSON.parse(JSON.stringify(toDocument(second.workspace,[testKit]))));
  expect(buildStage(restored,"s2",registry).items[0]?.state.value).toBe(2);
  expect(buildStage(restored,"s1",registry).items[0]?.state.value).toBe(9);
});

it("preserves the scene on a text revision and supports explicit clearing", () => {
  const first = setup();
  const edited = writeStep(first,"s1",{text:"New words.",revise:true,controls:[]},registry);
  expect(edited.step.controls).toEqual([]);
  expect(edited.step.changes).toEqual(first.steps.s1!.changes);
  expect(first.steps.s1!.controls).toEqual(["t"]);
  expect(() => writeStep(first,"s2",{text:"Oops",revise:true},registry)).toThrow(/written/);
  expect(() => writeStep(first,"s2",{text:"Oops",run:"air"},registry)).toThrow(/play/);
  expect(() => writeStep(first,"s2",{text:"Oops",run:"t",controls:[]},registry)).toThrow(/controls/);
});

it("follows formula dependencies for when goals, and supplies the estimate control", () => {
  const first = setup();
  const result = writeStep(first,"s2",{text:"Turn it.", changes:[{do:"define",formulas:{twice:"2*t"}}],
    task:{type:"goal",when:"twice < 8",prompt:"Find the low range."}},registry);
  expect(result.step.controls).toEqual(["t"]);
  const guess = writeStep(first,"s2",{text:"Guess.",task:{type:"estimate",guess:"air",answer:"0",within:0.1,prompt:"Which setting?"}},registry);
  expect(guess.step.controls).toEqual(["air"]);
});

it("renders symmetric signed patterns without literal second sections", () => {
  expect(formatNumber(-30,"+$0;-$0")).toBe("−$30");
  expect(formatNumber(5,"+0.0%;-0.0%")).toBe("+5.0%");
});

it("keeps earned progress through copy edits but discards it after a changed task", () => {
  const first = writeStep(createWorkspace("Quiz",["Pick"]),"s1",{
    text:"Choose.",task:{type:"choice",prompt:"Which?",options:[{label:"A",correct:true},{label:"B"}]}
  },registry).workspace;
  first.tasks.s1 = {done:true,attempts:2,revision:0};
  const edit = writeStep(first,"s1",{text:"Choose one.",revise:true},registry);
  expect(edit.keepInteraction).toBe(true);
  expect(edit.workspace.tasks.s1).toEqual({done:true,attempts:2,revision:1});
  const updated = writeStep(edit.workspace,"s1",{text:"Choose one.",revise:true,
    task:{type:"choice",prompt:"Which now?",options:[{label:"A"},{label:"B",correct:true}]}},registry);
  expect(updated.keepInteraction).toBe(false);
  expect(updated.workspace.tasks.s1).toBeUndefined();
});

it("selects positive, negative and zero sections for controls as well as readouts", () => {
  expect([4,-4,0].map(n => formatNumber(n,"+0;-0;0"))).toEqual(["+4","−4","0"]);
  expect(formatNumber(-4,"0.0;(0.0);'none'")).toBe("(4.0)");
  expect(formatNumber(0,"0.0;(0.0);'none'")).toBe("none");
  expect(formatNumber(2,"0 'a;b'")).toBe("2 a;b");
});

it("defers goal tests on bound measurements until the component publishes", () => {
  for (const when of ["twice > 4","twice == 0"]) {
    const result = writeStep(setup(),"s2",{
      text:"Try a different speed.", controls:["t"],
      changes:[
        {do:"define", values:{reading:{min:0,max:1,value:0,measured:true}}, formulas:{twice:"2*reading"}},
        {do:"bind",binding:{from:{component:"dial",property:"value"},to:{value:"reading"}}}
      ],
      task:{type:"goal",prompt:"Move the dial.",when}
    },registry);
    expect(result.step.task?.type).toBe("goal");
  }
});

it("displays fractional percentages without snapping them to zero or one", async () => {
  const { applyChanges, emptyStage, modelOf, sampleScopes } = await import("../src/index.ts");
  const {stage} = applyChanges(emptyStage(),[{do:"define",values:{
    fraction:{min:0,max:0.9,value:0.6,format:"0%"},
    points:{min:0,max:100,value:60,format:"0%"}
  }}],registry);
  const model = modelOf(stage);
  expect(formatNumber(0.6,model.formatOf("fraction"))).toBe("60%");
  expect(formatNumber(60,model.formatOf("points"))).toBe("60%");
  expect(sampleScopes(model,["fraction"]).length).toBeGreaterThan(20);
});

it("shows a readout's fraction as a percentage", async () => {
  const { formatLive, ScopeModel } = await import("../src/index.ts");
  const model = new ScopeModel({
    price:{min:10,max:75,value:30,format:"$0"},
    rate:{min:0,max:10,value:6,format:"0%"},
    got:{min:0,max:1,value:0,measured:true}
  },{});
  const show = (expr: string, format: string) => formatLive(expr,{price:30,rate:6,got:0.5},model,format);
  expect(show("min(1, 100/(400-5*price))","0%")).toBe("40%");
  expect(show("100*min(1, 100/(400-5*price))","0%")).toBe("40%");
  expect(show("rate/12","0.0%")).toBe("0.5%");
  expect(show("got","0.0%")).toBe("0.5%");
});

it("accepts quoted spreadsheet units without displaying quote marks", () => {
  expect(formatNumber(30,'0"%"')).toBe("30%");
  expect(formatNumber(20,'0" cups"')).toBe("20 cups");
});

it("puts commas in long numbers, but not in what may be a year", () => {
  expect(formatNumber(2300, "$0")).toBe("$2,300");
  expect(formatNumber(1234567.891, "$0.000")).toBe("$1,234,567.891");
  expect(formatNumber(1995, "0")).toBe("1995");
  expect(formatNumber(12500, "0 km")).toBe("12,500 km");
});

it("shows one currency sign, and reads && as and", () => {
  const { step } = writeStep(createWorkspace("P", ["One"]), "s1", {
    text: "At **${price}** or ${cups}.", controls: ["price", "cups"], locked: ["cups"],
    task: { type: "goal", prompt: "Get between.", when: "price > 40 && price < 60" },
    notes: [{ when: "price > 5 && price < 40", text: "At ${price}." }],
    changes: [{ do: "define", values: { price: { value: 30, min: 0, max: 90, format: "$0" }, cups: { value: 2, min: 0, max: 9 } } }, { do: "add", items: [{ kind: "test.dial", id: "dial", state: { value: { "=": "price" } } }] }],
  }, registry);
  expect(step.text).toBe("At **{price}** or ${cups}.");
  expect(step.notes[0]!.text).toBe("At {price}.");
  expect(step.controls).toEqual(["price"]);
});

it("grouped number patterns, as spreadsheets write them", () => {
  expect(["$0,0", "$0,000", "$#,##0", "$0,0.00"].map((f) => formatNumber(1403.4, f))).toEqual(["$1,403", "$1,403", "$1,403", "$1,403.40"]);
  expect(formatNumber(1403, "0,0 people")).toBe("1,403 people");
  expect(formatNumber(-250000, "$0,0")).toBe("−$250,000");
});

it("a lesson value quoted in a component's own text is refused, not shown raw", () => {
  const model = new ScopeModel({ product: { value: 6, min: -9, max: 9 } } as never, {});
  expect(liveIssues({ points: [{ id: "p", label: "{product}" }] }, model, "items[0]")).toHaveLength(1);
  expect(liveIssues({ label: "x^{product}", code: "`${a} {product}`" }, model, "items[0]")).toEqual([]);
  expect(liveIssues({ groups: [{ id: "product" }], text: "{product} dots" }, model, "items[0]")).toEqual([]);
});
