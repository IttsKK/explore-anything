import type { ActivityEvent, ActivityKind, Workspace } from "@explore/protocol";

const MAX_EVENTS = 500;

export interface NewEvent {
  kind: ActivityKind;
  summary: string;
  target?: string;
  detail?: Record<string, unknown>;
}

export function record(ws: Workspace, event: NewEvent, now = new Date()): Workspace {
  const seq = (ws.activity.at(-1)?.seq ?? 0) + 1;
  const entry: ActivityEvent = { seq, at: now.toISOString(), ...event };
  const activity = [...ws.activity, entry].slice(-MAX_EVENTS);
  return { ...ws, activity, updatedAt: entry.at };
}

/** Events the AI hasn't seen, and the workspace with its cursor advanced. */
export function takeUnread(ws: Workspace): { events: ActivityEvent[]; workspace: Workspace } {
  const events = ws.activity.filter((e) => e.seq > ws.readCursor);
  const cursor = ws.activity.at(-1)?.seq ?? ws.readCursor;
  return { events, workspace: { ...ws, readCursor: cursor } };
}

export function unreadCount(ws: Workspace): number {
  return ws.activity.filter((e) => e.seq > ws.readCursor).length;
}
