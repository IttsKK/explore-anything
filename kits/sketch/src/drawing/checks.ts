import type { z } from "zod";
import type { ChildShape, GridShape, ShapeIn } from "./kinds.ts";

/** The most shapes in one drawing, children included. */
export const MAX_SHAPES = 80;

interface Drawing {
  shapes: ShapeIn[];
  focus: string[];
  details?: { title: string; parts: string[] }[];
}

type Issue = (path: (string | number)[], message: string) => void;

/** Every shape, with where it sits in the state, children included. */
export function eachShape(shapes: ShapeIn[], visit: (s: ShapeIn | ChildShape, path: (string | number)[], depth: number) => void): void {
  const walk = (list: (ShapeIn | ChildShape)[], at: (string | number)[], depth: number) =>
    list.forEach((s, i) => {
      visit(s, [...at, i], depth);
      if ((s.kind === "group" || s.kind === "handle") && s.children) walk(s.children, [...at, i, "children"], depth + 1);
    });
  walk(shapes, ["shapes"], 0);
}

/** Cross-field checks, with messages that say what to do. Cheap: it runs on every frame a value moves. */
export function checkDrawing(d: Drawing, ctx: z.RefinementCtx): void {
  const issue: Issue = (path, message) => ctx.addIssue({ code: "custom", path, message });
  const seen = new Set<string>();
  const grids = new Map<string, GridShape>();
  let count = 0;
  eachShape(d.shapes, (s, path) => {
    count++;
    if (s.id !== undefined) {
      if (seen.has(s.id)) issue([...path, "id"], `"${s.id}" is used twice; ids must be unique across the drawing, children included`);
      seen.add(s.id);
    }
    if (s.kind === "section") {
      // Its reaches and gates are parts too: focus and details can name them.
      [...s.reaches, ...s.gates].forEach((part, j) => {
        if (part.id === undefined) return;
        const at = j < s.reaches.length ? ["reaches", j] : ["gates", j - s.reaches.length];
        if (seen.has(part.id)) issue([...path, ...at, "id"], `"${part.id}" is used twice; ids must be unique across the drawing, children included`);
        seen.add(part.id);
      });
      // Each reach and gate is a part the AI wrote; what the kit draws for them doesn't count against it.
      count += s.reaches.length + s.gates.length;
      if (s.gates.length !== s.reaches.length - 1)
        issue([...path, "gates"], `${s.reaches.length} reaches need ${s.reaches.length - 1} gate${s.reaches.length === 2 ? "" : "s"}, one between each pair; there ${s.gates.length === 1 ? "is" : "are"} ${s.gates.length}. A gate that is always open is { "open": 1 }`);
    }
    if (s.kind === "grid") {
      if (s.id) grids.set(s.id, s);
      checkGrid(s, path, issue);
    }
    if (s.kind === "path" && s.closed && s.arrow && s.arrow !== "none") issue([...path, "arrow"], "Arrowheads go on open paths; drop arrow, or set closed: false");
    if (s.kind === "text" && s.value !== undefined && !s.text.includes("{}")) issue([...path, "text"], "Put {} in the text where the value goes, e.g. '{} bpm'");
  });
  if (count > MAX_SHAPES) issue(["shapes"], `${count} shapes, children included; a drawing holds ${MAX_SHAPES}. Use a grid for many cells, or split the idea over two steps`);

  d.shapes.forEach((s, i) => {
    if (s.kind !== "handle") return;
    const at = ["shapes", i];
    if (!s.id) issue([...at, "id"], "A handle needs an id: the lesson reads and moves it by shapes.<id>.x");
    if (s.around) {
      if (s.r === undefined) issue([...at, "r"], "A handle with around needs r, the circle's radius");
      if (s.angle === undefined) issue([...at, "angle"], 'A handle with around needs angle, e.g. {"=": "a"}');
    } else if (s.x === undefined || s.y === undefined) issue([...at], "A handle needs x and y (or around, r and angle)");
    if (typeof s.snap === "string" && !grids.has(s.snap)) {
      const names = [...grids.keys()].map((g) => `"${g}"`).join(", ");
      issue([...at, "snap"], `No grid "${s.snap}" to snap to; ${names ? `grids are ${names}` : "give snap a step in units, or add a grid with an id"}`);
    }
  });

  const titles = new Set<string>();
  (d.details ?? []).forEach((x, i) => {
    if (titles.has(x.title)) issue(["details", i, "title"], `"${x.title}" is used twice; give each part its own title`);
    titles.add(x.title);
    x.parts.forEach((id, j) => {
      if (!seen.has(id)) issue(["details", i, "parts", j], `No shape "${id}" for "${x.title}"; give the shape that id, or use one of ${[...seen].slice(0, 8).map((y) => `"${y}"`).join(", ") || "(no ids yet)"}`);
    });
  });

  d.focus.forEach((id, i) => {
    if (!seen.has(id)) issue(["focus", i], `No shape "${id}" to focus; give the shape that id, or use one of ${[...seen].slice(0, 8).map((x) => `"${x}"`).join(", ") || "(no ids yet)"}`);
  });
}

function checkGrid(g: GridShape, path: (string | number)[], issue: Issue): void {
  if (!g.cells) return;
  if (g.cells.length > g.rows) issue([...path, "cells"], `${g.cells.length} rows of cells; the grid has ${g.rows} rows`);
  g.cells.forEach((row, r) => {
    const n = [...row].length;
    if (n > g.cols) issue([...path, "cells", r], `Row ${r + 1} has ${n} cells; the grid has ${g.cols} columns`);
    if (!g.key) return;
    for (const ch of new Set(row)) {
      if (ch !== " " && !(ch in g.key)) {
        const known = Object.keys(g.key).map((k) => `'${k}'`).join(", ");
        issue([...path, "cells", r], `'${ch}' in row ${r + 1} isn't in the key; the key has ${known}`);
      }
    }
  });
}
