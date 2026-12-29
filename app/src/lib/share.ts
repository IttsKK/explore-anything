import { packLesson, toShared } from "@explore/engine";
import { playLink, project, type Workspace } from "@explore/protocol";
import { copyText } from "../home/copy.ts";

/** Links open on the public site, so they're offered once it's up. */
export const canShare = project.published || import.meta.env?.DEV === true;

/** Copies a link that carries the whole lesson. Its length, or 0 if it couldn't be made or the clipboard refused. */
export async function copyLink(lesson: Workspace | Promise<Workspace>): Promise<number> {
  const link = Promise.resolve(lesson).then(async (ws) => playLink(await packLesson(toShared(ws))));
  try {
    // Handed over as a promise: Safari's engine only allows a copy that starts in the click itself.
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": link.then((text) => new Blob([text], { type: "text/plain" })) })]);
    return (await link).length;
  } catch {
    return link.then(async (text) => ((await copyText(text)) ? text.length : 0), () => 0);
  }
}
