import type { Workspace, WorkspaceDocument } from "@explore/protocol";

/**
 * Everything the renderer needs from where it runs. The Tauri window is one
 * host; inline hosts (MCP Apps) can be another without touching the renderer.
 */
export interface Host {
  save(doc: WorkspaceDocument): void;
  /** Loads a saved workspace for reopening. */
  load?(id: string): Promise<WorkspaceDocument | undefined>;
  /**
   * Native window buttons the host draws over the header's left edge (the macOS
   * close, minimise and zoom). The header leaves them `inset` pixels (until
   * `show` resolves to where they really end) and shows them only while it
   * shows itself, with their middle at `centre` (px from the window's top: the title's middle).
   */
  controls?: { inset: number; show(shown: boolean, centre?: number): Promise<number | null | undefined> | void };
  /** Copies a link to this lesson, where the host can make one. How long the link is, or 0 if the clipboard refused. */
  share?(lesson: Workspace): Promise<number>;
  /** Puts text on the clipboard. */
  copy?(text: string): Promise<boolean>;
  /** Records clips of the lesson being played with, where the host can see its own window. */
  clip?: {
    /** Gets ready (a browser asks first). `grab` is the whole page as it looks now, `stop` lets go of it. */
    start(): Promise<{ grab(): Promise<Blob | undefined>; stop(): void }>;
    /** Keeps the finished file where the learner will find it, and says where that is. */
    save(name: string, file: Blob): Promise<string>;
    /** Shows a saved file in its folder. */
    reveal?(path: string): void;
  };
  /**
   * Set where the learner has no agent behind the lesson (someone else's, opened from a link).
   * Nothing offers to tell their AI about a step, and the end says this instead of "ask in chat".
   */
  guest?: { line: string; action: string; href: string };
  /** Back to the learner's lessons (the app's home), where the host has one. */
  home?(): void;
  /**
   * Keeps a small picture of the lesson's visual (see Thumbnails), where the host shows lessons as pictures.
   * `theme`: the one it was drawn in; hosts keep one per theme.
   */
  thumbnail?(id: string, image: Blob, theme: "light" | "dark"): Promise<void> | void;
  /** Writes a recording the learner asked to keep to a file on this computer, and says where. */
  keepRecording?(name: string, data: Blob): Promise<string>;
}
