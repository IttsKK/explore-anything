import { changeHeld, countAttempt, formatNumber, propagate, record, resolveItems, valueHeld, writesFrom } from "@explore/engine";
import { stepOf, type Item, type Scalar } from "@explore/protocol";
import { easeTo, easing, interrupt, LIVE, settleEase } from "./motion.ts";
import { checkGoal, holdNow, spoilsPrediction } from "./tasks.ts";
import type { WorkspaceRuntime } from "./runtime.svelte.ts";

/**
 * What the learner does. A change without `settled` is mid-gesture (a drag);
 * a settled one is recorded for the AI, counted toward an open goal and made undoable.
 * A goal is only met when the learner lets go: passing over the target mid-drag doesn't
 * end the step under their hand.
 */
export function setValue(rt: WorkspaceRuntime, name: string, value: number, settled: boolean): void {
  if (held(rt, settled) || !(name in rt.model.values)) return;
  // Locked by the step, or a checked estimate's guess (engine hold.ts); a done goal holds nothing.
  if (valueHeld(holdNow(rt), name)) return;
  // The learner takes over: the step's beats jump to their end first.
  rt.beats.finish();
  interrupt(rt, name);
  noteGuess(rt, [name]);
  const v = rt.model.clamp(name, value);
  // A new gesture starts from the picture as it is, so undo goes back to something real.
  if (!rt.dragging.has(`value:${name}`)) settleEase(rt);
  begin(rt);
  if (settled) rt.dragging.delete(`value:${name}`);
  else rt.dragging.add(`value:${name}`);
  const from = rt.current[name];
  if (v !== from) {
    applyValues(rt, { [name]: v }, rt.stage.items);
    // Whole steps (people, cups): the picture travels to the new one rather than jumping.
    if (from !== undefined && stepOf(rt.model.values[name]!) !== undefined) easeTo(rt, name, from, v);
  }
  if (settled) {
    const def = rt.model.values[name]!;
    settle(rt, name, `Set ${def.label ?? name} to ${formatNumber(v, def.format)}.`);
    checkGoal(rt);
  }
}

export function learnerChange(rt: WorkspaceRuntime, id: string, patch: Record<string, unknown>, summary?: string): void {
  if (held(rt, summary !== undefined)) return;
  const index = rt.stage.items.findIndex((i) => i.id === id);
  const item = rt.stage.items[index];
  if (!item) return;
  const parsed = rt.registry.get(item.kind).spec.state.safeParse({ ...item.state, ...patch });
  if (!parsed.success) return console.warn("[exa] change rejected:", parsed.error.issues);
  const state = parsed.data as Record<string, unknown>;
  const items = rt.stage.items.with(index, { ...item, state });
  if (rt.aiActing) {
    // The AI's move: no activity, no undo step, and its values become the new "before".
    rt.rebase([id]);
    rt.stage = { ...rt.stage, items };
    return;
  }
  const writes = writesFrom(item, item.state, state, rt.model);
  if (spoilsPrediction(rt, id, writes) || changeHeld(holdNow(rt), writes)) return;
  rt.beats.finish();
  interrupt(rt, Object.keys(writes).find((n) => n === rt.playing));
  noteGuess(rt, Object.keys(writes));
  begin(rt);
  if (!summary) gesture(rt, id);
  applyValues(rt, writes, items);
  if (summary) {
    rt.dragging.delete(id);
    settle(rt, id, summary);
    checkGoal(rt);
  }
}

/**
 * Merges new values, works every live field out again, and checks the step's goal. A frame of a
 * run the learner started (`run`) isn't a new touch: pressing Play was (motion.ts), so feedback
 * on a goal the run meets stays up while the run carries on past it.
 */
export function applyValues(rt: WorkspaceRuntime, values: Record<string, number>, items: Item[], { run = false }: { run?: boolean } = {}): void {
  const changed = Object.keys(values).length > 0;
  if (changed) rt.current = { ...rt.current, ...values };
  // A value set again has a number again.
  if (changed && rt.empty.some((n) => n in values)) rt.empty = rt.empty.filter((n) => !(n in values));
  rt.stage = { ...rt.stage, items: changed ? resolveItems(items, rt.scope, rt.model, rt.registry) : items };
  if (!run) rt.touched = true;
  checkGoal(rt);
}

export function publish(rt: WorkspaceRuntime, id: string, values: Record<string, Scalar | null>): void {
  rt.values.set(id, values);
  if ((rt.rebaseUntil.get(id) ?? 0) > Date.now()) {
    const seen = Object.fromEntries(Object.entries(rt.values.of(id)).map(([k, v]) => [`${id}.${k}`, v]));
    rt.workspace = { ...rt.workspace, lastSeen: { ...rt.workspace.lastSeen, ...seen } };
  }
  // Mid-ease, components draw in-between values: nothing they publish is a real change or meets a goal.
  // The last frame draws the true value, and what they publish then counts.
  // (A live scene is never given in-between values, so what it says always counts.)
  // While beats run values the picture is mid-way too; its last frame publishes what counts.
  if ((easing(rt) !== undefined && rt.stage.items.find((i) => i.id === id)?.kind !== LIVE) || rt.beats.running) return;
  if (!rt.stage.bindings.some((b) => b.from.component === id)) return checkGoal(rt);
  const cleared = Object.keys(values).filter((k) => values[k] === null);
  const out = propagate(rt.stage, id, rt.values.of(id), rt.registry, cleared);
  const emptied = out.emptied.filter((n) => !rt.empty.includes(n));
  if (emptied.length) rt.empty = [...rt.empty, ...emptied];
  // An empty value that gets its number back is a write, even if the number is the one it had.
  const writes = Object.fromEntries(Object.entries(out.values).map(([n, v]) => [n, rt.model.clamp(n, v)]).filter(([n, v]) => rt.current[n as string] !== v || rt.empty.includes(n as string)));
  if (out.stage === rt.stage && !Object.keys(writes).length) return checkGoal(rt);
  rt.stage = out.stage;
  // While a run plays, what components publish follows its frames (taking hold stops it first).
  if (Object.keys(writes).length) applyValues(rt, writes, rt.stage.items, { run: !!rt.playing });
  else checkGoal(rt);
}

/**
 * A component mid-gesture. Most end theirs with a summary; one that just stops sending is
 * taken as let go after a moment, so a goal never waits on a drag that's over.
 */
const quiet = new WeakMap<WorkspaceRuntime, Map<string, ReturnType<typeof setTimeout>>>();
function gesture(rt: WorkspaceRuntime, id: string): void {
  rt.dragging.add(id);
  const timers = quiet.get(rt) ?? new Map<string, ReturnType<typeof setTimeout>>();
  quiet.set(rt, timers);
  clearTimeout(timers.get(id));
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      if (rt.dragging.delete(id)) checkGoal(rt);
    }, 900),
  );
}

/** An estimate can be checked once the learner has set their guess. */
function noteGuess(rt: WorkspaceRuntime, names: string[]): void {
  const task = rt.workspace.steps[rt.workspace.at]?.task;
  if (task?.type === "estimate" && names.includes(task.guess)) rt.guessed = true;
}

/** After a goal snaps mid-gesture, the rest of that gesture is ignored so the snap holds. */
function held(rt: WorkspaceRuntime, settled: boolean): boolean {
  if (!rt.heldUntilSettled) return false;
  if (settled) rt.heldUntilSettled = false;
  return true;
}

export function begin(rt: WorkspaceRuntime): void {
  rt.history.begin({ current: rt.current, items: rt.stage.items });
  rt.dirty = true;
}

export function settle(rt: WorkspaceRuntime, target: string, summary: string): void {
  rt.history.settle({ current: rt.current, items: rt.stage.items });
  let ws = record(rt.workspace, { kind: "changed", target, summary });
  ws = countAttempt(ws, ws.at);
  rt.commit(ws);
}
