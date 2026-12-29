import type { BeatVerb } from "@explore/protocol";

/**
 * How beats look, for any kit: the window animates the elements a component tags
 * with `data-part="<id>"` (or a whole component's frame), so kits only say where
 * their parts are. Before a part's beat, a style sheet keeps it hidden, which holds
 * even for elements that mount late, so the finished picture never flashes first.
 * The hold is !important, so a kit's own entrance fade or inline style can't show a
 * part early; when a part's beat starts it is marked shown and the hold lets it go.
 * What lasts after a beat (a glow, flowing dots) is a style rule too, so it
 * survives a kit redrawing its parts and shows at once when the learner comes back.
 *
 * Kits can refine two things: a `data-halo` element inside a part is shown for
 * highlight instead of a glow, and a `data-flow` path (hidden with
 * display="none") is what flow runs dots along, in --exa-flow if the part sets it (accent
 * otherwise: a pipe coloured by its temperature runs ink dots, not a "cold" blue).
 */

export const EASE = "cubic-bezier(.45,0,.2,1)";
const EASE_OUT = "cubic-bezier(.2,.7,.2,1)";
const SOFT = "color-mix(in srgb, var(--exa-accent) 55%, transparent)";

/** A beat as the page plays it: which elements, doing what, when (ms on the document timeline). */
export interface Effect {
  selector: string;
  verb: BeatVerb | "fade";
  /** The whole component's frame rather than a part of it. */
  whole: boolean;
  start: number;
  ms: number;
}

let sheets = 0;
/** Every beat animation's id, so tools (the play-tester) can tell a beat's draw-in from a kit redrawing. */
export const BEAT_ANIMATION = "exa-beat";
const SHOWN = "data-beat-shown";
/** Beats that bring a part in, so hold it back until they start. */
const brings = (e: Effect) => e.verb === "appear" || e.verb === "draw" || e.verb === "fade";

/** One window's beat styles and running animations. */
export class BeatDom {
  readonly key = `beats-${++sheets}`;
  private hold: HTMLStyleElement | undefined;
  private lasting: HTMLStyleElement | undefined;
  private running = new Set<Animation>();
  /** Per-beat animations of strokes and fills, stopped when that beat ends so live changes show. */
  private passing = new Map<Effect, Animation[]>();
  private applied = new Map<Effect, WeakSet<Element>>();
  private restore: [HTMLElement | SVGElement, string, string][] = [];
  private shown = new Set<Element>();

  /** Scopes a selector to this window's visual. */
  scope = (sel: string) => `[data-beats="${this.key}"] ${sel}`;

  private sheet(which: "hold" | "lasting"): HTMLStyleElement | undefined {
    if (typeof document === "undefined") return undefined;
    let el = this[which];
    if (!el) {
      el = document.createElement("style");
      el.dataset.exa = `${this.key}-${which}`;
      document.head.append(el);
      this[which] = el;
    }
    return el;
  }

  /** Hides what beats will bring in, until each one's beat starts. */
  holdBack(effects: Effect[]): void {
    const held = effects.filter(brings).map((e) => `${this.scope(e.selector)}:not([${SHOWN}])`);
    const sheet = this.sheet("hold");
    if (sheet) sheet.textContent = held.length ? `${[...new Set(held)].join(",\n")} { opacity: 0 !important; visibility: hidden !important; }` : "";
  }

  /** What stays once a beat has played: highlights glow and flows run, on this step. */
  keep(effects: Effect[]): void {
    const rules: string[] = [];
    for (const e of effects) {
      const sel = this.scope(e.selector);
      if (e.verb === "highlight" && e.whole) rules.push(`${sel} { box-shadow: inset 0 0 0 2px ${SOFT}; }`);
      else if (e.verb === "highlight") {
        rules.push(`${sel}:not(:has([data-halo])) { filter: drop-shadow(0 0 4px ${SOFT}); }`);
        rules.push(`${sel} [data-halo] { opacity: 0.32 !important; }`);
      } else if (e.verb === "flow") {
        rules.push(
          `${sel} [data-flow] { display: inline; fill: none; stroke: var(--exa-flow, var(--exa-accent)); stroke-width: 3.4px; stroke-linecap: round; stroke-dasharray: 0.1 13; pointer-events: none; animation: exa-beat-flow 0.7s linear infinite; }`,
        );
      }
    }
    if (rules.length) rules.push("@keyframes exa-beat-flow { to { stroke-dashoffset: -13.1; } }", "@media (prefers-reduced-motion: reduce) { [data-flow] { animation: none !important; } }");
    const sheet = this.sheet("lasting");
    if (sheet) sheet.textContent = rules.join("\n");
  }

  /** Starts a beat on every element of its target that's there now and hasn't started it yet. */
  play(effect: Effect, root: ParentNode, now: number): void {
    const done = this.applied.get(effect) ?? new WeakSet<Element>();
    this.applied.set(effect, done);
    for (const el of root.querySelectorAll(effect.selector)) {
      if (done.has(el)) continue;
      done.add(el);
      this.animate(el as HTMLElement | SVGElement, effect, now);
    }
  }

  /** A beat is over: a part that mounts after it (a kit redrawing) just shows. */
  release(effect: Effect, root: ParentNode): void {
    if (brings(effect)) for (const el of root.querySelectorAll(`${effect.selector}:not([${SHOWN}])`)) this.show(el);
  }

  /** A beat has run its course: its strokes and fills go back to drawing themselves. */
  settle(effect: Effect): void {
    for (const a of this.passing.get(effect) ?? []) {
      a.cancel();
      this.running.delete(a);
    }
    this.passing.delete(effect);
  }

  /** Ends every beat: animations go, nothing is held back, what lasts stays. */
  clear({ keepLasting = true } = {}): void {
    for (const a of this.running) a.cancel();
    this.running.clear();
    this.passing.clear();
    this.applied.clear();
    for (const [el, prop, value] of this.restore) el.style.setProperty(prop, value);
    this.restore = [];
    for (const el of this.shown) el.removeAttribute(SHOWN);
    this.shown.clear();
    if (this.hold) this.hold.textContent = "";
    if (!keepLasting && this.lasting) this.lasting.textContent = "";
  }

  destroy(): void {
    this.clear({ keepLasting: false });
    this.hold?.remove();
    this.lasting?.remove();
    this.hold = this.lasting = undefined;
  }

  private add(el: Element, keys: Keyframe[], opts: KeyframeAnimationOptions, start: number, effect?: Effect): Animation {
    const a = el.animate(keys, { fill: "both", ...opts });
    a.id = BEAT_ANIMATION;
    a.startTime = start;
    this.running.add(a);
    if (effect) this.passing.set(effect, [...(this.passing.get(effect) ?? []), a]);
    return a;
  }

  private animate(el: HTMLElement | SVGElement, e: Effect, now: number): void {
    // The beat takes over this part's entrance: whatever the kit was still drawing in finishes now.
    for (const a of el.getAnimations({ subtree: true })) {
      if (this.running.has(a)) continue;
      const end = a.effect?.getComputedTiming().endTime;
      if (typeof end === "number" && Number.isFinite(end)) a.finish();
    }
    const start = Math.min(e.start, now);
    const ms = e.ms;
    if (brings(e)) this.show(el);
    if (e.verb === "fade") return void this.add(el, [{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: EASE_OUT }, start);
    if (e.verb === "appear") return this.appear(el, e, start);
    if (e.verb === "draw") return this.draw(el, e, start);
    if (e.verb === "flow") {
      for (const path of el.querySelectorAll("[data-flow]")) this.add(path, [{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: EASE_OUT }, start, e);
      return;
    }
    if (e.verb === "highlight") return this.highlight(el, e, start);
  }

  private appear(el: HTMLElement | SVGElement, e: Effect, start: number): void {
    // An SVG element placed by its transform attribute would lose it to a CSS transform, so it only fades.
    const scales = el instanceof SVGElement && !el.hasAttribute("transform") && !e.whole;
    if (!scales) return void this.add(el, [{ opacity: 0 }, { opacity: 1 }], { duration: e.ms, easing: EASE_OUT }, start);
    this.inline(el, "transform-box", "fill-box");
    this.inline(el, "transform-origin", "center");
    this.add(el, [{ opacity: 0, transform: "scale(0.86)" }, { opacity: 1, transform: "scale(1)" }], { duration: e.ms, easing: "cubic-bezier(.2,1.3,.4,1)" }, start);
  }

  /** Lines draw along their length; fills and words come in as the outline closes. */
  private draw(el: HTMLElement | SVGElement, e: Effect, start: number): void {
    this.add(el, [{ opacity: 1 }, { opacity: 1 }], { duration: e.ms }, start);
    if (!(el instanceof SVGElement)) return void this.add(el, [{ opacity: 0 }, { opacity: 1 }], { duration: e.ms, easing: EASE_OUT }, start, e);
    const nodes = [el, ...el.querySelectorAll("*")];
    for (const node of nodes) {
      if (node.closest("[data-flow],[data-halo]")) continue;
      const css = getComputedStyle(node);
      if (node instanceof SVGGeometryElement && strokes(css)) {
        let length = 0;
        try {
          length = node.getTotalLength();
        } catch {
          /* not measurable (not rendered yet): it fades below instead */
        }
        if (length > 0) {
          this.add(node, [{ strokeDasharray: `${length} ${length}`, strokeDashoffset: length }, { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0 }], { duration: e.ms, easing: EASE }, start, e);
          if (fills(css)) this.add(node, [{ fillOpacity: 0 }, { fillOpacity: 0, offset: 0.45 }, { fillOpacity: Number(css.fillOpacity) || 1 }], { duration: e.ms, easing: EASE_OUT }, start, e);
          continue;
        }
      }
      if (node instanceof SVGGeometryElement || node instanceof SVGTextElement || node instanceof SVGImageElement) {
        if (node.parentElement?.closest("text")) continue;
        const to = Number(css.opacity);
        this.add(node, [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: Number.isFinite(to) ? to : 1 }], { duration: e.ms, easing: EASE_OUT }, start, e);
      }
    }
  }

  /** A glow pulses out and settles to what stays (keep). */
  private highlight(el: HTMLElement | SVGElement, e: Effect, start: number): void {
    const opts = { duration: e.ms, easing: EASE_OUT, fill: "backwards" as FillMode };
    if (e.whole) return void this.add(el, [{ boxShadow: `inset 0 0 0 2px transparent` }, { boxShadow: `inset 0 0 0 5px ${SOFT}`, offset: 0.35 }, { boxShadow: `inset 0 0 0 2px ${SOFT}` }], opts, start, e);
    const halos = el.querySelectorAll("[data-halo]");
    if (halos.length) {
      for (const h of halos) this.add(h, [{ opacity: 0 }, { opacity: 0.7, offset: 0.35 }, { opacity: 0.32 }], opts, start, e);
      return;
    }
    this.add(el, [{ filter: `drop-shadow(0 0 0px ${SOFT})` }, { filter: `drop-shadow(0 0 10px var(--exa-accent))`, offset: 0.35 }, { filter: `drop-shadow(0 0 4px ${SOFT})` }], opts, start, e);
  }

  private show(el: Element): void {
    el.setAttribute(SHOWN, "");
    this.shown.add(el);
  }

  private inline(el: HTMLElement | SVGElement, prop: string, value: string): void {
    this.restore.push([el, prop, el.style.getPropertyValue(prop)]);
    el.style.setProperty(prop, value);
  }
}

const strokes = (css: CSSStyleDeclaration) => css.stroke !== "none" && !/rgba\(0, 0, 0, 0\)|transparent/.test(css.stroke) && parseFloat(css.strokeWidth) > 0 && Number(css.strokeOpacity) > 0;
const fills = (css: CSSStyleDeclaration) => css.fill !== "none" && !/rgba\(0, 0, 0, 0\)|transparent/.test(css.fill);
