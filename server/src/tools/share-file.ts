import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { promisify } from "node:util";
import { SharedLesson } from "@explore/engine";
import { filedLink, project, repoLesson } from "@explore/protocol";
import { thumbs, writeAtomic } from "../browser/store.ts";

/**
 * A lesson as a file: in the learner's own GitHub repo, where its link is short and a README can point at it,
 * or on its way to a gist. Explore Anything only writes the file. Committing, pushing or posting it is theirs to do.
 */
const run = promisify(execFile);
const git = (cwd: string, ...args: string[]) => run("git", ["-C", cwd, ...args], { timeout: 5000 }).then((r) => r.stdout.trim(), () => undefined);

export const slug = (title: string): string => title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || "lesson";

/** What the file says first, for whoever comes across it in a repo. fromShared ignores it. */
const fileText = (lesson: SharedLesson) => `${JSON.stringify({ about: `An Explore Anything lesson. Play it at ${project.site}`, ...lesson }, null, 1)}\n`;

/** The lesson already in this file, if that's what it is: only then may it be written over. */
function lessonIn(path: string): SharedLesson | undefined {
  try {
    return SharedLesson.safeParse(JSON.parse(readFileSync(path, "utf8"))).data;
  } catch {
    return undefined;
  }
}

/** A name in this folder that's free, or already this lesson's. */
function placeFor(folder: string, lesson: SharedLesson): string {
  const name = slug(lesson.title);
  for (let i = 1; ; i++) {
    const path = join(folder, `${name}${i > 1 ? `-${i}` : ""}.json`);
    if (!existsSync(path) || lessonIn(path)?.title === lesson.title) return path;
  }
}

/** owner/repo of a GitHub remote, however it's written. */
export const githubOf = (remote: string | undefined): [string, string] | undefined => {
  const [, owner, repo] = /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(remote ?? "") ?? [];
  return owner && repo ? [owner, repo] : undefined;
};

/** Text for a README: a stranger's title can't break out of it. */
const words = (text: string) => text.replace(/[\\[\]()<>!`*_|\r\n]/g, " ").replace(/\s+/g, " ").trim();

export async function toRepo(lesson: SharedLesson, id: string, folder: string): Promise<string> {
  if (!isAbsolute(folder) || !existsSync(folder) || !statSync(folder).isDirectory()) throw new Error("folder has to be the full path of a folder that exists in their project.");
  const at = realpathSync(folder);
  const root = await git(at, "rev-parse", "--show-toplevel");
  if (!root) throw new Error("That folder isn't in a git repository. Use to: \"gist\" for a short link without one.");
  const path = placeFor(at, lesson);
  const inRepo = relative(realpathSync(root), path).split(sep).join("/");
  const [owner, repo] = githubOf(await git(at, "remote", "get-url", "origin")) ?? [];
  const filed = owner && repo ? repoLesson(owner, repo, inRepo) : undefined;
  // A folder with a space or an accent in it: the link couldn't name the file.
  if (/[^\w./-]/.test(inRepo)) throw new Error(`A link can't name ${inRepo}. Use a folder with only letters, numbers, dots, dashes and underscores in its path.`);
  writeAtomic(path, fileText(lesson));
  const image = await picture(id, path);
  if (!filed) return `Wrote ${path}. This repo has no GitHub remote called origin, so there's no link yet: once it's on GitHub, call this again.`;
  const link = filedLink(filed);
  const title = words(lesson.title);
  // Beside the lesson, and so found from a README at the top of the repo.
  const shown = image && relative(realpathSync(root), image).split(sep).join("/");
  return [
    `Wrote ${path}${image ? ` and a picture of it, ${image}` : ""}. Nothing is committed or pushed.`,
    `Its link, which works once the file is on the default branch of a public repo: ${link}`,
    `For the README, if they want it there (ask before editing it):\n${shown ? `[![${title}](${shown})](${link})\n\n` : ""}[Play with it: ${title}](${link})`,
    `The picture is still. For one that moves, they can press Share in the lesson's window, record a clip, save it as a GIF and use that instead.`,
    "Anyone can read what's in the file. If the lesson shows something private about their code or data, say so before they push it.",
  ].join("\n\n");
}

/** The lesson's picture from home, copied beside its file. The window takes it once things settle, so a lesson only just written may need a moment. */
async function picture(id: string, lessonPath: string, waitMs = Number(process.env.EXPLORE_PICTURE_WAIT ?? 5000)): Promise<string | undefined> {
  const load = () => thumbs.load(id, "light") ?? thumbs.load(id, "dark");
  let bytes = load();
  for (const until = Date.now() + waitMs; !bytes && Date.now() < until; bytes = load()) await new Promise((r) => setTimeout(r, 250));
  if (!bytes) return undefined;
  const to = lessonPath.replace(/json$/, bytes[0] === 0xff ? "jpg" : bytes[0] === 0x89 ? "png" : "webp");
  writeAtomic(to, bytes);
  return to;
}

export function toGist(lesson: SharedLesson): string {
  const path = join(mkdtempSync(join(tmpdir(), "explore-anything-")), `${slug(lesson.title)}.json`);
  writeAtomic(path, fileText(lesson));
  return [
    `Wrote ${path}. It isn't online yet.`,
    `If they're happy for anyone with the link to read it, run: gh gist create ${path}`,
    `That prints https://gist.github.com/<user>/<id>. Their short link is then ${project.site}/play/?gist=<user>/<id>`,
    "Without gh, they can paste the file into gist.github.com themselves. If the lesson shows something private, say so first.",
  ].join("\n\n");
}
