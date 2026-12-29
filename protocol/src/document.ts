import type { Workspace } from "./workspace.ts";

export const DOCUMENT_FORMAT = "exa.workspace";
export const DOCUMENT_VERSION = 2;

/**
 * How a workspace is saved and (later) shared: versioned, self-describing and
 * free of machine-specific paths, so it can move between people intact.
 * Version 2: a workspace holds a lesson (plan and steps).
 */
export interface WorkspaceDocument {
  format: typeof DOCUMENT_FORMAT;
  version: number;
  /** Kit id → kit version the workspace was made with. */
  kits: Record<string, string>;
  workspace: Workspace;
}
