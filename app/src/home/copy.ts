import type { LessonSummary } from "@explore/protocol";

/**
 * What the learner pastes into any agent to work on a lesson again: reopen it in
 * Explore Anything by its workspace id, then change or continue it as they ask. It ends where
 * they say what they want; sent as it is, the agent reopens it and asks.
 */
export const editPrompt = (l: LessonSummary): string =>
  `Reopen my Explore Anything lesson "${l.title}" (open_lesson with workspace "${l.id}") so I can change or continue it. Here's what I'd like: `;

export const COPIED = "Prompt copied: paste it to your agent";
export const NOT_COPIED = "Couldn't copy the prompt. Try again?";

/** Copies a lesson's edit prompt; returns the line home shows (and reads out) either way. */
export async function copyPrompt(lesson: LessonSummary): Promise<string> {
  return (await copyText(editPrompt(lesson))) ? COPIED : NOT_COPIED;
}

/** Copies text to the clipboard; falls back to a hidden field where the clipboard API isn't allowed. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.append(field);
      field.select();
      const ok = document.execCommand("copy");
      field.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
