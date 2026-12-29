import { Run } from "../../kits/physics/src/world/run.ts";
import { keyOf, resolveSetup } from "../../kits/physics/src/world/setup.ts";
import { runValues } from "../../kits/physics/src/world/publish.ts";
import { world } from "../../kits/physics/src/world/spec.ts";

import { distribution } from "../../kits/flow/src/distribution/spec.ts";
import { plan, frame, total, holds } from "../../kits/flow/src/distribution/model.ts";

// Offline only. Never ship extra simulation code in an agent's context.
export function probe(kind: string, input: unknown) {
  if (kind === "flow.distribution") {
    const state = distribution.state.parse(input);
    const p = plan({
      pool:state.pool, rounds:state.rounds,
      shares:state.recipients.map(r => r.share),
      earns:state.recipients.map(r => r.earns),
      spend:state.recipients.map(r => r.spend ?? state.spend),
    });
    const f = frame(p, state.at ?? state.rounds + 1);
    const accounted = [...f.poolLeft,...holds(f)].reduce((sum,x) => sum+x, f.inTransit);
    if (Math.abs(accounted-state.pool) > 1e-7*Math.max(1,state.pool)) throw Error("Distribution lost part of its pool");
    return {total:total(f),spent:f.spent,end:p.end,limit:p.limit};
  }
  if (kind !== "physics.world") return;
  const state = world.state.parse(input);
  const setup = resolveSetup(state);
  const run = new Run(keyOf(setup), setup);
  run.extend(state.until);
  return runValues(run, state.until);
}
