import { z } from "zod";

/** Every workspace tool accepts an optional workspace id; it defaults to the one this session opened last. */
export const workspaceField = {
  workspace: z.string().optional().describe("Workspace id from open_lesson. Defaults to the lesson you opened most recently."),
};
