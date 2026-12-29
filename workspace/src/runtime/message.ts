/** What the slot under a step says: an answer's feedback, a met goal, or a live note. */
export interface Message {
  tag?: string;
  tone?: "ok" | "warn";
  text: string;
  /** Changes every time, so the view can replay its motion. */
  stamp: number;
}

export const message = (text: string, tag?: string, tone?: Message["tone"]): Message => ({
  text,
  ...(tag ? { tag } : {}),
  ...(tone ? { tone } : {}),
  stamp: Date.now() + Math.random(),
});
