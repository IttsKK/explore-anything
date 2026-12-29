import { expect, it, vi } from "vitest";
import { fetchFiled, filedIn, filedLink, project } from "../protocol/src/index.ts";

const play = `${project.site}/play/`;

it("reads a lesson's place from our links and from GitHub's own pages", () => {
  const lesson = filedIn(`${play}?gh=ada/engine/docs/how-it-works.json`)!;
  expect(lesson.from).toEqual(["https://raw.githubusercontent.com/ada/engine/HEAD/docs/how-it-works.json", "https://cdn.jsdelivr.net/gh/ada/engine/docs/how-it-works.json"]);
  expect(filedLink(lesson)).toBe(`${play}?gh=ada/engine/docs/how-it-works.json`);
  expect(filedIn("?gh=ada/my.repo@v1.2/a.json")!.from[0]).toBe("https://raw.githubusercontent.com/ada/my.repo/v1.2/a.json");
  for (const page of ["https://github.com/ada/engine/blob/main/docs/a.json", "https://raw.githubusercontent.com/ada/engine/main/docs/a.json"]) expect(filedIn(page)!.query).toBe("gh=ada/engine@main/docs/a.json");
  const id = "0123456789abcdef0123456789abcdef";
  expect(filedIn(`https://gist.github.com/ada/${id}`)).toEqual(filedIn(`${play}?gist=ada/${id}`));
});

it("ignores addresses that aren't one lesson file on GitHub", () => {
  for (const bad of ["https://example.com/?gh=ada/engine/a.json", "?gh=ada/engine/../../other/a.json", "?gh=ada/../a.json", "?gh=ada/engine@../x/a.json", "?gh=ada/engine/a.html", "https://github.com/ada/engine", "https://evil.com/https://github.com/a/b/blob/main/a.json", `${play}bowline/`, "?gist=ada/nothex"]) expect(filedIn(bad), bad).toBeUndefined();
});

it("falls back to the second address, and says why when there's no file", async () => {
  const lesson = filedIn("?gh=ada/engine/a.json")!;
  const get = vi.fn(async (url: string | URL | Request) => (String(url).includes("jsdelivr") ? new Response('{"title":"x"}') : new Response("", { status: 429 })));
  expect(await fetchFiled(lesson, get as typeof fetch)).toEqual({ title: "x" });
  expect(get).toHaveBeenCalledTimes(2);
  await expect(fetchFiled(lesson, (async () => new Response("", { status: 404 })) as typeof fetch)).rejects.toThrow(/public/);
  await expect(fetchFiled(lesson, (async () => { throw new Error("offline"); }) as typeof fetch)).rejects.toThrow(/reach GitHub/);
  await expect(fetchFiled(lesson, (async () => new Response("<html>")) as typeof fetch)).rejects.toThrow(/isn't an Explore Anything lesson/);
});
