import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function exampleFiles(root, kit) {
  const jsonIn = (dir) => existsSync(dir)
    ? readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => join(dir, name))
    : [];
  const own = kit ? [kit] : readdirSync(join(root, "kits"));
  const shared = jsonIn(join(root, "docs/examples")).filter((file) => !kit ||
    [...readFileSync(file, "utf8").matchAll(/"kind"\s*:\s*"([^".]+)\./g)].some((match) => match[1] === kit));
  return [...shared, ...own.flatMap((id) => jsonIn(join(root, "kits", id, "examples")))];
}

export function qualityFingerprint(root) {
  const hash = createHash("sha256");
  const add = (relative) => {
    const path = join(root, relative);
    if (!existsSync(path)) return;
    hash.update(relative).update("\0").update(readFileSync(path)).update("\0");
  };
  const walk = (relative) => {
    for (const entry of readdirSync(join(root, relative), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(relative, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) add(path);
    }
  };
  add("installer/skill/explore-anything/SKILL.md");
  for (const path of ["app/src", "engine/src", "workspace/src", "protocol/src", "server/src", "server/scripts", "scripts", "test", "docs/examples", "docs/kits/coverage.json", "docs/kits/demos.json", "pnpm-lock.yaml"]) {
    if (path.endsWith(".json") || path.endsWith(".yaml")) add(path);
    else walk(path);
  }
  for (const id of readdirSync(join(root, "kits")).sort()) {
    for (const dir of ["src", "test", "examples", "idea"]) {
      const at = join("kits", id, dir);
      if (existsSync(join(root, at))) walk(at);
    }
  }
  return hash.digest("hex");
}
