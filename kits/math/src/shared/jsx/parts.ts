import type JXG from "jsxgraph";

/**
 * Parts for beats: every element a board draws while a part is being drawn gets
 * `data-part="<id>"` on its node (a curve and its name together), so a step's
 * beats can draw, show or highlight it. Draw code says which part comes next;
 * nothing else changes.
 */
const drawing = new WeakMap<JXG.Board, string | undefined>();
const tagged = new WeakSet<JXG.Board>();

/** From here on, what's drawn on `board` belongs to part `id`; undefined: to no part. */
export function drawingPart(board: JXG.Board, id: string | undefined): void {
  drawing.set(board, id);
}

/** Tags what `board` creates with the part being drawn (see drawingPart). Once per board. */
export function tagParts(board: JXG.Board): void {
  if (tagged.has(board)) return;
  tagged.add(board);
  const create = board.create.bind(board);
  board.create = ((type: string, parents: unknown[], attrs?: Record<string, unknown>) => {
    const el = create(type as never, parents as never, attrs as never) as JXG.GeometryElement;
    const id = drawing.get(board);
    const node = (el as { rendNode?: Element } | undefined)?.rendNode;
    if (id && node?.setAttribute) node.setAttribute("data-part", id);
    return el;
  }) as typeof board.create;
}
