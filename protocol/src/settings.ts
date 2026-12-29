import { z } from "zod";

export const Settings = z.object({
  /** Open explanations directly (default) or offer first. */
  presentation: z.enum(["open", "offer"]).default("open"),
  theme: z.enum(["system", "light", "dark"]).default("system"),
  /** How home shows your lessons: thumbnails in a grid (default), or a list. */
  homeView: z.enum(["grid", "list"]).default("grid"),
});
export type Settings = z.infer<typeof Settings>;

/** Written by the app so local MCP servers can find it. */
export const RuntimeInfo = z.object({
  port: z.number().int(),
  token: z.string(),
  pid: z.number().int(),
  version: z.string(),
});
export type RuntimeInfo = z.infer<typeof RuntimeInfo>;
