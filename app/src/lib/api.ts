import type { Settings, WorkspaceDocument } from "@explore/protocol";
import { browserApi } from "../hosts/browser-api.ts";
import { tauriApi } from "../hosts/tauri-api.ts";
import { webApi } from "../hosts/web-api.ts";
import { isServed, isTauri } from "./launch.ts";

/** What the app's windows need from it: saved lessons, settings, and moving between home and a lesson. */
export interface Api {
  loadWorkspace(id: string): Promise<WorkspaceDocument | undefined>;
  saveWorkspace(doc: WorkspaceDocument): Promise<void>;
  /** Every saved document as saved; home reads the ones it can (see summarizeAll). */
  listWorkspaces(): Promise<unknown[]>;
  /** Deletes the lesson and its thumbnail. */
  deleteWorkspace(id: string): Promise<void>;
  /** A small picture of a lesson's visual (WebP or JPEG) in the theme it was drawn in, from its window. */
  saveThumbnail(id: string, theme: Theme, image: Blob): Promise<void>;
  /** The lesson's thumbnail in that theme, if it has one. */
  loadThumbnail(id: string, theme: Theme): Promise<Blob | undefined>;
  /** Every thumbnail and when it was made (ms), so home fetches only new ones. */
  listThumbnails(): Promise<ThumbInfo[]>;
  /** Writes a recording the learner asked to keep to a file. Returns where it is. */
  keepRecording(name: string, data: Blob): Promise<string>;
  /** As saved; parse with Settings to fill in defaults. */
  loadSettings(): Promise<unknown>;
  saveSettings(settings: Settings): Promise<void>;
  /** Home: show this lesson in home's place. */
  openLesson(id: string): Promise<void>;
  /** A lesson window: go back to home in its place. */
  goHome(): Promise<void>;
  /** Home has drawn: show its window. */
  homeReady(): Promise<void>;
}

export type Theme = "light" | "dark";
export interface ThumbInfo {
  id: string;
  theme: Theme;
  saved: number;
}

let current: Api | undefined;

/** Tauri inside the app, Explore Anything's local server in a tab it opened, a localStorage stand-in in a dev browser. */
export function getApi(): Api {
  current ??= isTauri() ? tauriApi : isServed() ? webApi : browserApi;
  return current;
}
