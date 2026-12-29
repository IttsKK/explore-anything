import raw from "./project.json" with { type: "json" };

/**
 * A lesson kept as a file on GitHub, in someone's own repo or gist. Its link stays short however big the
 * lesson is, and following the file in the repo is all it takes to update it. There's no server of ours in it:
 * whoever opens the link fetches the file from GitHub.
 */
export interface FiledLesson {
  /** The part of our link that names it: "gh=owner/repo/path.json" or "gist=owner/id". */
  query: string;
  /** Where the file can be fetched from, best first. All of them allow any site to read them. */
  from: string[];
}

const OWNER = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})";
const NAME = "[\\w.-]{1,100}";
const PATH = "(?:[\\w.-]+/)*[\\w.-]+\\.json";
const GH = new RegExp(`[?&]gh=(${OWNER})/(${NAME}?)(?:@(${NAME}))?/(${PATH})(?=$|[&#\\s)])`);
const BLOB = new RegExp(`^https://(?:github\\.com/(${OWNER})/(${NAME})/(?:blob|raw)|raw\\.githubusercontent\\.com/(${OWNER})/(${NAME}))/(${NAME})/(${PATH})(?=$|[?#])`);
const GIST = new RegExp(`(?:[?&]gist=|^https://gist\\.github\\.com/)(${OWNER})/([0-9a-f]{20,40})(?=$|[&#?\\s)/])`);

/** No "." or "..": each part is a name, so an address can't climb out of the repo it says. */
const plain = (...parts: string[]) => parts.every((p) => p.split("/").every((s) => !/^\.+$/.test(s)));

/** The lesson file a link points at: ours (…/play/?gh=… or ?gist=…), or the file's own page on GitHub. */
export function filedIn(text: string): FiledLesson | undefined {
  const link = text.trim();
  const ours = link.startsWith("?") || link.startsWith(`${raw.site}/play/`);
  const gist = GIST.exec(link);
  if (gist && (ours || link.startsWith("https://gist.github.com/"))) return gistLesson(gist[1]!, gist[2]!);
  const gh = ours ? GH.exec(link) : undefined;
  if (gh) return repoLesson(gh[1]!, gh[2]!, gh[4]!, gh[3]);
  const blob = BLOB.exec(link);
  return blob ? repoLesson((blob[1] ?? blob[3])!, (blob[2] ?? blob[4])!, blob[6]!, blob[5]) : undefined;
}

/** A lesson at `path` in a public repo: on its default branch, or at `ref`. */
export function repoLesson(owner: string, repo: string, path: string, ref?: string): FiledLesson | undefined {
  if (!plain(repo, path, ref ?? "x")) return undefined;
  return {
    query: `gh=${owner}/${repo}${ref ? `@${ref}` : ""}/${path}`,
    from: [`https://raw.githubusercontent.com/${owner}/${repo}/${ref ?? "HEAD"}/${path}`, `https://cdn.jsdelivr.net/gh/${owner}/${repo}${ref ? `@${ref}` : ""}/${path}`],
  };
}

export const gistLesson = (owner: string, id: string): FiledLesson => ({ query: `gist=${owner}/${id}`, from: [`https://gist.githubusercontent.com/${owner}/${id}/raw`] });

/** The link that plays it in any browser. */
export const filedLink = (lesson: FiledLesson): string => `${raw.site}/play/?${lesson.query}`;

/** Far past any real lesson. */
const MAX_BYTES = 1_000_000;

/** Fetches the file. What's in it came from a stranger: fromShared checks it. */
export async function fetchFiled(lesson: FiledLesson, get: typeof fetch = fetch): Promise<unknown> {
  let missing = false;
  for (const url of lesson.from) {
    const res = await get(url, { signal: AbortSignal.timeout(10_000), credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => undefined);
    missing ||= res?.status === 404;
    if (!res?.ok || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) continue;
    const text = await res.text().catch(() => "");
    if (!text || text.length > MAX_BYTES) continue;
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("That file isn't an Explore Anything lesson.");
    }
  }
  throw new Error(missing ? "There's no lesson file there. It has to be pushed, and in a public repo or gist." : "Couldn't reach GitHub to get this lesson. Try again in a moment.");
}
