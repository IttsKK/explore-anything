// Evidence for reviewers, never a grade. Some excellent lessons have no controls.
export function teachingReview(steps) {
  const prompts = [];
  const decisions = [];
  const controlSets = new Set();
  for (const [i, step] of steps.entries()) {
    const name = "s" + (i + 1);
    if (step.controls?.length) controlSets.add([...step.controls].sort().join(", "));
    if (["predict", "choice"].includes(step.task?.type)) decisions.push(name);
    if (step.task?.type === "predict" && step.readouts?.length) {
      const labels = step.readouts.map(r => r.label).join(", ");
      prompts.push(`${name} — check whether visible readouts (${labels}) already answer “${step.task.prompt}”`);
    }
  }
  if (decisions.length >= 3 && decisions.length * 2 >= steps.length)
    prompts.push(`${decisions.join(", ")} — check whether each question adds new reasoning. Try the lesson without the quizzes.`);
  return { decisions, controlSets: [...controlSets], prompts };
}
