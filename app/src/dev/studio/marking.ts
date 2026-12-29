import type { Mark } from "./api.ts";

/**
 * Plain words for what the reviewer marked, so a builder can find it without the picture:
 * the words on it, what kind of thing it is, and where it sits (a component by kind and id,
 * the steps panel, the controls).
 */
export function describe(el: Element): string {
  const words = (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
  const quoted = words ? ` "${words.length > 48 ? `${words.slice(0, 46)}…` : words}"` : "";
  return `${kindOf(el)}${quoted}${placeOf(el)}`;
}

function kindOf(el: Element): string {
  const role = el.getAttribute("role");
  if (role) return role;
  const tag = el.tagName.toLowerCase();
  const named: Record<string, string> = { button: "button", input: "control", text: "text", tspan: "text", path: "shape", line: "line", circle: "circle", ellipse: "shape", rect: "box", polygon: "shape", polyline: "line", img: "image", h1: "heading", h2: "heading", h3: "heading", p: "text", li: "list item" };
  return named[tag] ?? (el.closest("svg") ? "shape" : "area");
}

function placeOf(el: Element): string {
  const frame = el.closest("section.frame");
  if (frame) return ` in ${frame.getAttribute("aria-label") ?? "a component"}${frame.getAttribute("data-item") ? ` "${frame.getAttribute("data-item")}"` : ""}`;
  if (el.closest(".controls")) return " in the controls";
  if (el.closest(".steps")) return " in the steps panel";
  const heading = [...el.ownerDocument.querySelectorAll("h1, h2, h3")].filter((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
  return heading?.textContent?.trim() ? ` under "${heading.textContent.trim().slice(0, 40)}"` : "";
}

/** An outlined area: the words inside it, so the note still says what's there. */
export function describeArea(doc: Document, r: { x: number; y: number; w: number; h: number }): string {
  const inside = [...doc.querySelectorAll("text, button, h1, h2, h3, p, li, label, [aria-label]")]
    .filter((el) => {
      const b = el.getBoundingClientRect();
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      return b.width > 0 && cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
    })
    .map((el) => (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim())
    .filter((t, i, all) => t && t.length < 60 && all.indexOf(t) === i)
    .slice(0, 4);
  const first = doc.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2);
  return `area${inside.length ? ` with ${inside.map((t) => `"${t}"`).join(", ")}` : ""}${first ? placeOf(first) : ""}`;
}

/** The page's own scroll, so a mark lands on the same spot when the note is opened again. */
export const scrollOf = (doc: Document) => Math.round(doc.scrollingElement?.scrollTop ?? 0);

export const round = (m: Omit<Mark, "what" | "scroll">) => ({ x: Math.round(m.x), y: Math.round(m.y), w: Math.round(m.w), h: Math.round(m.h) });
