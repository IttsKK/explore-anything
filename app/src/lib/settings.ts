import { Settings } from "@explore/protocol";
import type { Api } from "./api.ts";

/** The learner's settings, with defaults for anything missing or unreadable. */
export async function loadSettings(api: Api): Promise<Settings> {
  const parsed = Settings.safeParse((await api.loadSettings().catch(() => undefined)) ?? {});
  return parsed.success ? parsed.data : Settings.parse({});
}
