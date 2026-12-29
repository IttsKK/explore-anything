import { installSkills, removeSkills } from "skills";
import { assets } from "./assets.ts";

export const SKILL_NAME = "explore-anything";

const quiet = { telemetry: false, audit: false, scope: "global", mode: "copy" } as const;

/** Installs the Explore Anything skill into each agent's global skills folder. Returns the agent ids that got it. */
export async function installSkill(skillAgents: string[]): Promise<{ installed: string[]; failed: string[] }> {
  if (!skillAgents.length) return { installed: [], failed: [] };
  const result = await installSkills(assets.skillSource(), { ...quiet, agents: skillAgents, skills: [SKILL_NAME] });
  const installed = [...new Set(result.installed.map((t) => t.agent))];
  return { installed, failed: skillAgents.filter((a) => !installed.includes(a)) };
}

export async function removeSkill(skillAgents: string[]): Promise<void> {
  if (!skillAgents.length) return;
  await removeSkills([SKILL_NAME], { scope: "global", agents: skillAgents, telemetry: false });
}
