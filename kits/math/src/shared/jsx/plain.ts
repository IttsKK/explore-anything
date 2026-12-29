import type JXG from "jsxgraph";

/**
 * JSXGraph writes labels as HTML and runs formulas it finds in them. A lesson's words can come
 * from anyone (a shared link), so on our boards they're only ever words: nothing in a label
 * becomes markup, except the raised and lowered text JSXGraph makes of x^2 and x_1.
 */
export const plain = (words: string): string =>
  words
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/&lt;(\/?su[bp])&gt;/g, "<$1>");

type Drawn = { plaintext: string };
type Inner = { renderer: { updateText(el: Drawn): void }; create(type: string, parents: unknown[], attrs?: unknown): unknown };

/** Call on a board before anything is drawn on it. */
export function plainText(board: JXG.Board): void {
  const inner = board as unknown as Inner;
  const { renderer } = inner;
  const write = renderer.updateText;
  renderer.updateText = function (this: unknown, el: Drawn) {
    const words = el.plaintext;
    if (typeof words === "string") el.plaintext = plain(words);
    try {
      write.call(this, el);
    } finally {
      el.plaintext = words;
    }
  };
  // Given as a function, a text's words are never searched for formulas to run.
  const create = inner.create;
  inner.create = function (this: unknown, type: string, parents: unknown[], attrs?: unknown) {
    const words = type === "text" ? parents[2] : undefined;
    return create.call(this, type, typeof words === "string" ? [parents[0], parents[1], () => words, ...parents.slice(3)] : parents, attrs);
  };
}
