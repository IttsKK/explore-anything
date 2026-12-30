// What still has to be right before a release.   node scripts/release-check.mjs [--tag v0.1.0]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const text = (f) => readFileSync(join(root, f), "utf8");
const json = (f) => JSON.parse(text(f));
const problems = [];
const need = (ok, what) => ok || problems.push(what);

const project = json("protocol/src/project.json");
const { version, repository, mcpName, homepage } = json("installer/package.json");
const tag = process.argv.includes("--tag") ? process.argv[process.argv.indexOf("--tag") + 1] : undefined;
need(!tag || tag === `v${version}`, `the tag is ${tag}, but installer/package.json says ${version}`);
for (const [file, v] of [["app/src-tauri/tauri.conf.json", json("app/src-tauri/tauri.conf.json").version], ["server.json", json("server.json").version], ["server.json's package", json("server.json").packages[0].version], ["plugin/.claude-plugin/plugin.json", json("plugin/.claude-plugin/plugin.json").version]]) need(v === version, `${file} is ${v}, not ${version}`);
need(text("CHANGELOG.md").includes(`## ${version}`), `CHANGELOG.md has nothing for ${version}`);
need(project.published, "protocol/src/project.json: published is false, so share links and the app download stay off");
for (const f of ["README.md", "installer/README.md"]) need(project.macApp === !/Mac app .*on its way/.test(text(f)), `${f} says the Mac app is ${project.macApp ? "on its way" : "here"}, but macApp is ${project.macApp} in protocol/src/project.json`);
need(repository.url === `git+https://github.com/${project.repo}.git` && homepage === project.site, "installer/package.json names another repository or site");
need(mcpName === json("server.json").name && mcpName === `io.github.${project.repo}`, "mcpName, server.json and the repo's name don't match");

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter((f) => existsSync(join(root, f)));
const owner = project.repo.toLowerCase();
for (const f of files) {
  const { size } = statSync(join(root, f));
  if (size > 5_000_000) problems.push(`${f} is ${(size / 1e6).toFixed(1)} MB`);
  if (size > 2_000_000 || /\.(png|jpe?g|webp|woff2|ico|icns|mp4)$/.test(f)) continue;
  const body = text(f);
  if (/\/Users\/(?!you\b|name\b|me\b|someone\b|x\b)[a-z]+\//.test(body)) problems.push(`${f} has a path from someone's computer`);
  if (/-----BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_[A-Za-z0-9]{30,}|\bsk-[A-Za-z0-9-]{30,}|\bnpm_[A-Za-z0-9]{30,}/.test(body)) problems.push(`${f} looks like it has a secret in it`);
  if (/\.(md|yml|json)$/.test(f)) for (const [, repo] of body.matchAll(/github\.com\/([\w-]+\/(?:lai|explore-anything))\b/gi)) if (repo.toLowerCase() !== owner) problems.push(`${f} links to ${repo}, not ${project.repo}`);
}
for (const f of ["README.md", "CONTRIBUTING.md", "docs/development.md", "docs/remote-agents.md"]) {
  if (!existsSync(join(root, f))) { problems.push(`${f} is missing`); continue; }
  for (const [, to] of text(f).replace(/```[\s\S]*?```/g, "").matchAll(/(?:\]\(|src="|href=")(?!https?:|#|mailto:|explore-anything:)([^)#"]+)/g)) if (!existsSync(join(root, f, "..", to))) problems.push(`${f} links to ${to}, which isn't there`);
}

console.log(problems.length ? [...new Set(problems)].map((p) => `  ✗ ${p}`).join("\n") : "Ready to release.");
process.exit(problems.length ? 1 : 0);
