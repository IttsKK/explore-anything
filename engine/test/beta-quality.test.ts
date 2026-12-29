import { expect, it } from "vitest";
import { createWorkspace, writeStep } from "../src/index.ts";
import { drawingProblems } from "../src/visuals.ts";
import { emptyStage, modelOf } from "../src/stage.ts";
import { registry } from "./fixture.ts";
import type { Stage } from "@explore/protocol";

it("flags discarded fields at authoring time and catches a disconnected control", () => {
  const first = writeStep(createWorkspace("Demo",["A","B"]), "s1", {
    text:"Turn the dial.", controls:["p"], changes:[
      {do:"define", values:{p:{value:1,min:0,max:10}},formulas:{double:"2*p"}},
      {do:"add",items:[{id:"a",kind:"test.dial",state:{xAxis:{},marks:[{x:2,color:"red"}]},display:{}}]}
    ]
  }, registry);
  expect(first.warnings.join(" ")).toMatch(/xAxis.*marks\[\].color/);
  expect(first.warnings.join(" ")).toContain("no link");
  const second = writeStep(first.workspace,"s2",{
    text:"Now the dial follows.",controls:["p"],changes:[
      {do:"update",patches:[{id:"a",state:{value:{"=":"double"},highlights:[]}}]}
    ]
  },registry);
  expect(second.warnings.join(" ")).toContain("highlights");
  expect(second.warnings.join(" ")).not.toContain("no link");
});

it("distinguishes the plotted inverse demand equation from the quantity formula", () => {
  function warnings(expr:string, xMax:number) {
    const stage = emptyStage();
    stage.items.push({id:"g",kind:"math.plot",state:{
      functions:[{label:"Demand",expr}],points:[{label:"Demand",x:6,y:4}],
      xRange:[0,xMax],yRange:[0,10]
    },display:{}} as unknown as Stage["items"][number]);
    return drawingProblems(stage,emptyStage(),modelOf(stage)).join(" ");
  }
  expect(warnings("14-2*x",14)).toContain("disagree");
  expect(warnings("7-x/2",5)).toContain("outside");
  expect(warnings("7-x/2",14)).toBe("");
});

it("derives a follow-up goal from the previous step without leaking unrelated controls", () => {
  const first = writeStep(createWorkspace("Demo", ["Explore","Find"]), "s1", {
    text:"Watch the dial.", controls:["angle","speed"],
    readouts:[{label:"Speed",of:"speed"},{label:"Lift ratio",of:"ratio",format:"0.0x",tone:"accent"}],
    changes:[
      {do:"define",values:{angle:{value:1,min:0,max:10},speed:{value:1,min:0,max:10}},formulas:{lift:"2*angle",ratio:"lift/10"}},
      {do:"add",items:[{id:"a",kind:"test.dial",state:{value:{"=":"ratio"}},display:{}}]}
    ]
  }, registry).workspace;
  const goal = {text:"Adjust the angle.", task:{type:"goal" as const,prompt:"Find balance.",reach:{of:"ratio",to:1,within:0.01}}};
  const next = writeStep(first,"s2",goal,registry).step;
  expect(next.controls).toEqual(["angle"]);
  expect(next.readouts).toEqual([first.steps.s1!.readouts[1]]);
  expect(writeStep(first,"s2",{...goal,readouts:[],controls:["angle","speed"]},registry).step).toMatchObject({readouts:[],controls:["angle","speed"]});
});

it("uses a named measurement on the first goal and honors an explicit empty list", () => {
  const ws = createWorkspace("Balance", ["Try"]);
  const draft = {
    text:"Adjust the angle.", controls:["angle"],
    task:{type:"goal" as const,prompt:"Find balance.",reach:{of:"ratio",to:1,within:0.01}},
    changes:[{do:"define" as const,values:{angle:{value:1,min:0,max:10}},formulas:{ratio:{expr:"angle/5",label:"Lift ratio"}}}]
  };
  expect(writeStep(ws,"s1",draft,registry).step.readouts).toEqual([{of:"ratio",label:"Lift ratio"}]);
  expect(writeStep(ws,"s1",{...draft,readouts:[]},registry).step.readouts).toEqual([]);
});
