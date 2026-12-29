import { DOCUMENT_FORMAT, DOCUMENT_VERSION, type KitManifest, type Workspace, type WorkspaceDocument } from "@explore/protocol";
import { invalid } from "./failure.ts";

export function toDocument(ws: Workspace, kits: readonly KitManifest[]): WorkspaceDocument {
  const used = new Set(Object.values(ws.steps).flatMap((s) => s.changes.flatMap((c) => (c.do === "add" ? c.items.map((i) => i.kind.split(".")[0]) : []))));
  const versions = Object.fromEntries(kits.filter((k) => used.has(k.id)).map((k) => [k.id, k.version ?? "0.0.0"]));
  return { format: DOCUMENT_FORMAT, version: DOCUMENT_VERSION, kits: versions, workspace: ws };
}

/**
 * Upgrades older documents step by step. Add a case per format version bump.
 * Version 1 (a free board of components, before lessons) has no upgrade: nothing was shared in it.
 */
const migrations: Record<number, (doc: WorkspaceDocument) => WorkspaceDocument> = {};

export function fromDocument(raw: unknown): Workspace {
  const doc = raw as Partial<WorkspaceDocument>;
  if (doc?.format !== DOCUMENT_FORMAT || typeof doc.version !== "number" || !doc.workspace) {
    throw invalid("Not an Explore Anything workspace document.");
  }
  if (doc.version > DOCUMENT_VERSION) throw invalid(`This workspace was made by a newer Explore Anything (format ${doc.version}).`);
  let current = doc as WorkspaceDocument;
  for (let v = current.version; v < DOCUMENT_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw invalid(`No migration from format ${v}.`);
    current = step(current);
  }
  return current.workspace;
}
