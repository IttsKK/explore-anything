import type { GoalTask, LessonStep } from "@explore/protocol";

/** Numbers as the prompt writes them: "$3", "3.50", "1,200", "7%"; live quotes ({p}) aren't numbers written in. */
function numbersIn(text: string): { n: number; decimals: number }[] {
  const plain = text.replace(/\{[^{}]*\}/g, "");
  return [...plain.matchAll(/(?<![\w.])-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|(?<![\w.])-?\d+(?:\.\d+)?/g)].map((m) => {
    const raw = m[0].replace(/,/g, "");
    return { n: Number(raw), decimals: raw.split(".")[1]?.length ?? 0 };
  });
}

/** The prompt writes `target`, to the precision it's written in ("$3" for 3, "3.3" for 3.33). */
const states = (prompt: string, target: number) => numbersIn(prompt).some(({ n, decimals }) => Math.abs(n - target) <= Math.max(1e-9, 0.5 * 10 ** -decimals));

const NUM = String.raw`-?\d+(?:\.\d+)?`;
const NAME = String.raw`[A-Za-z_]\w*`;
const COMPARISON = new RegExp(String.raw`^\s*(?:(${NAME})\s*(?:==|>=|<=|>|<)\s*(${NUM})|(${NUM})\s*(?:==|>=|<=|>|<)\s*(${NAME})|abs\(\s*(${NAME})\s*-\s*(${NUM})\s*\)\s*<=?\s*${NUM})\s*$`);

/** A condition on one bare value against a number: "p >= 7", "3 == p", "abs(p - 3) < 0.1". */
function bareTarget(when: string): { name: string; target: number } | undefined {
  const m = COMPARISON.exec(when);
  if (!m) return undefined;
  if (m[1]) return { name: m[1], target: Number(m[2]) };
  if (m[4]) return { name: m[4], target: Number(m[3]) };
  return { name: m[5]!, target: Number(m[6]) };
}

/**
 * A goal on one of the step's own controls whose target the prompt hands over
 * ("Set price to $3", with reach {of: "p", to: 3}): the learner moves a slider
 * to a number and finds out nothing. "Find the price where quantities match"
 * (reach on qs - qd) is a real goal and isn't flagged.
 */
export function givenTarget(task: GoalTask, step: LessonStep): string[] {
  let control: string | undefined;
  let target: number | undefined;
  if (task.reach && step.controls.includes(task.reach.of.trim()) && states(task.prompt, task.reach.to)) {
    control = task.reach.of.trim();
    target = task.reach.to;
  } else if (typeof task.when === "string") {
    const bare = bareTarget(task.when);
    if (!bare || !step.controls.includes(bare.name) || !states(task.prompt, bare.target)) return [];
    control = bare.name;
    target = bare.target;
  }
  if (control === undefined) return [];
  return [
    `task: "${task.prompt}" gives the number to set ${control} to (${target}), so the learner moves a slider to it and finds out nothing. Ask them to find or make something the visual shows instead ("find the price where nobody is left waiting"), and say the number in the feedback once they get there. If the step only sets up what to look at, make the move a 'set' change and ask about what it shows.`,
  ];
}
