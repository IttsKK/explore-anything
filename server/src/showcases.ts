import { existsSync, readFileSync } from "node:fs";
import catalogue from "./showcases.json";

// The installed server is one file. Source runs read the same JSON from the checkout.
declare const EXPLORE_SCENES: Record<string, string> | undefined;

export function sceneLoader({id, kit}: { id: string; kit: string }): (() => unknown) | undefined {
  if (typeof EXPLORE_SCENES !== "undefined") {
    const data = EXPLORE_SCENES[id];
    return data ? () => JSON.parse(data) : undefined;
  }
  const path = new URL(`../../kits/${kit}/examples/${id}.json`, import.meta.url);
  if (existsSync(path)) return () => JSON.parse(readFileSync(path, "utf8")).steps[0];
}

export const showcases = catalogue;
