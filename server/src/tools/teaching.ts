import { z } from "zod";

export const teaching = z.object({
  goal: z.string().trim().min(1).max(200),
  experience: z.string().trim().min(1).max(240),
  evidence: z.string().trim().min(1).max(200),
  limit: z.string().trim().min(1).max(200).describe("A concrete counterexample or limit. What tempting conclusion does the example NOT justify?"),
  practice: z.boolean().optional(),
}).optional().describe("Optional design notes. Before choosing tools, plan what they should understand, what they will see or do, and how a new case demonstrates understanding. Set practice:true for exam prep or practice, including short reviews.");

export function reminder(plan: NonNullable<z.infer<typeof teaching>>) {
  return `Teach through this experience: ${plan.experience} Evidence for “${plan.goal}”: ${plan.evidence}. ${plan.practice ? "Teach first. Consider a fresh case with feedback. Avoid a quiz on every step. Before grading, try to defend each wrong answer. If it fits, narrow the question." : "Make the consequence visible."} Respect this limit throughout: ${plan.limit}. Avoid invented numerical scales for categories. Replace stale visuals. Moving highlights over the same picture cannot carry a chapter.`;
}
