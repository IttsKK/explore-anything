import figtree from "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?inline";
import cases from "./runtime/cases.js?raw";
import core from "./runtime/core.js?raw";
import figure from "./runtime/figure.js?raw";
import flow from "./runtime/flow.js?raw";
import fluid from "./runtime/fluid.js?raw";
import input from "./runtime/input.js?raw";
import orbit from "./runtime/orbit.js?raw";
import plot from "./runtime/plot.js?raw";
import record from "./runtime/record.js?raw";
import shots from "./runtime/shots.js?raw";
import sound from "./runtime/sound.js?raw";
import walk from "./runtime/walk.js?raw";
import { SHARDS, type IconStrokes } from "@explore/kit-core/icons";

export type Range = { min: number; max: number; step?: number };
export interface Boot {
  /** Tells this frame's messages from any other's. */
  key: string;
  values: Record<string, number>;
  ranges: Record<string, Range>;
  check?: boolean;
  /** An explainer: the picture has the window's whole width. */
  wide?: boolean;
  /** Drawings of the icons the code names; null for one that doesn't exist. */
  icons?: Record<string, IconStrokes | null>;
}

/** The icons a scene names, ready to draw: its frame can't fetch anything itself. */
export async function iconsIn(code: string): Promise<Record<string, IconStrokes | null>> {
  const names = [...new Set([...code.matchAll(/\bexa\.icon\(\s*["'`]([a-z0-9-]+)["'`]/g)].map((m) => m[1]!))].slice(0, 40);
  return Object.fromEntries(await Promise.all(names.map(async (name) => {
    const shard = await SHARDS[name[0]!]?.().catch(() => undefined);
    return [name, (shard?.default as Record<string, IconStrokes> | undefined)?.[name] ?? null] as const;
  })));
}

/**
 * The sandbox: scripts only. No same-origin (so no reach into the window, its storage or the
 * app's commands), no forms or popups. The policy in the page stops it loading or sending
 * anything, `seal` stops the frame itself from going elsewhere, and LOCK takes away the one
 * way out no policy covers (WebRTC). scripts/live-check.mjs tries each.
 */
export const SANDBOX = "allow-scripts";
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'";

/**
 * A frame's own policy says nothing about where the frame goes next, so `location = "https://…?" + what`
 * would leave it. The page around it decides that: only this site's own pages may be framed.
 * Called before a scene's frame is made, in whatever page draws it.
 */
export function seal(doc: Document = document): void {
  if (doc.head.querySelector("meta[data-exa-seal]")) return;
  const meta = doc.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = "frame-src 'self'";
  meta.dataset.exaSeal = "";
  doc.head.append(meta);
}

const CSS = `
@font-face { font-family: "Figtree Variable"; src: url(${figtree}) format("woff2"); font-weight: 300 900; }
html, body { margin: 0; height: 100%; overflow: hidden; background: transparent; }
/* In a tall window the controls stay right under the picture, not at the bottom of the window. */
body { display: flex; flex-direction: column; justify-content: center; position: relative; font: 500 13px "Figtree Variable", system-ui, sans-serif; color: var(--exa-text); -webkit-font-smoothing: antialiased; user-select: none; -webkit-user-select: none; }
#stage { flex: 0 1 auto; min-height: 0; width: 100%; display: block; position: relative; }
#over > * { position: absolute; left: 0; top: 0; }
/* They shrink some of the way with the picture they sit on (fit in core.js). */
#over > * { scale: var(--at, 1); }
#over > [inert], #over.held > * { opacity: .45; }
.own { display: grid; gap: 3px; max-width: 100%; }
.own span { white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--exa-muted); }
.own input { box-sizing: border-box; width: 100%; height: 34px; padding: 0 11px; border: 0; border-radius: 10px; font: inherit; font-size: 14px; color: var(--exa-text); background: var(--exa-raised); box-shadow: 0 0 0 1px var(--exa-rule); user-select: text; -webkit-user-select: text; }
.own input[aria-invalid="true"] { box-shadow: 0 0 0 2px var(--exa-warn); }
.own input:focus { outline: 2px solid var(--exa-accent); outline-offset: 0; }
button:active { scale: .98; }
/* Fluids are painted under the picture (fluid.js). */
canvas.fluid { position: absolute; pointer-events: none; transition: opacity .35s; }
#stage text { font-family: inherit; font-variant-numeric: tabular-nums; paint-order: stroke; stroke-width: 3px; stroke-linejoin: round; pointer-events: none; }
#row { flex: none; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; align-content: flex-start; gap: 8px; padding: 4px 2px 5px; }
#row:not(:has(button:not([hidden]))):has(#say:empty) { display: none; }
#say { flex: 1; min-width: 150px; color: var(--exa-body); line-height: 1.3; font-variant-numeric: tabular-nums; }
/* With nothing to say it takes no room, so the sound button can sit beside the others. */
#row:not(.padded, .toured, .wait, .walking) #say:empty { min-width: 0; flex: 0 0 0; margin-left: -8px; }
button { font: inherit; font-weight: 600; height: 34px; padding: 0 14px; border: 0; border-radius: 10px; cursor: pointer; background: var(--exa-raised); color: var(--exa-text); box-shadow: 0 1px 2px color-mix(in srgb, var(--exa-ink) 10%, transparent), 0 0 0 1px var(--exa-rule); transition: scale .12s, background .15s, opacity .2s; }
#row.wait button:not(.step), #row.wait .skip { opacity: .45; pointer-events: none; }
#row.wait.wait:not(.walking) #say { font-size: 0; }
#row.wait:not(.walking) #say::before { content: "Answer first, then try it"; font-size: 13px; }
#stage.live * { pointer-events: none; }
#stage.live .hot, #stage.live .hot * { pointer-events: auto; }
#stage.live .hot:is(circle,rect), #stage.live .hot :is(circle,rect) { pointer-events: all; }
#stage.wait * { pointer-events: none !important; }
button:hover { background: var(--exa-hover); }
button.primary { background: var(--exa-accent); color: var(--exa-on-accent); box-shadow: 0 2px 0 var(--exa-accent-press); }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible { outline: 2px solid var(--exa-accent); outline-offset: 2px; }
button.sound { width: 34px; padding: 0; order: 9; margin-left: auto; color: var(--exa-muted); background: none; box-shadow: none; }
button.sound.off { width: auto; padding: 0 12px; display: inline-flex; align-items: center; gap: 6px; color: var(--exa-text); background: var(--exa-accent-soft); }
button.sound svg { width: 18px; height: 18px; vertical-align: middle; }
#row.padded #say { order: -1; flex: 1 0 100%; min-height: 17px; text-align: center; }
#row.toured #say { order: -2; flex: 1 0 100%; min-height: 2.7em; font-size: 15px; line-height: 1.35; text-align: center; text-wrap: balance; color: var(--exa-text); display: flex; align-items: center; justify-content: center; }
#row.walking > :not(.walk):not(#say):not(.sound), body:has(#row.walking) #over { display: none; }
.walk { display: flex; align-items: center; gap: 6px; flex: 1; }
.step { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.step svg { width: 15px; height: 15px; }
.walk .step { width: 38px; padding: 0; }
.walk .step.skip { width: auto; padding: 0 14px; margin-left: auto; }
.dots { display: flex; gap: 5px; margin-left: 6px; }
.dots i { width: 18px; height: 4px; border-radius: 2px; background: var(--exa-rule); transition: background .2s; }
.dots .was { background: var(--exa-muted); }
.dots .is { background: var(--exa-accent); }
.dots .yes { background: var(--exa-ok); }
.dots .no { background: var(--exa-warn); }
.dots.calls { margin-left: auto; padding-right: 4px; }
#row.walking > .dots { display: none; }
/* Cases have their own way on: the explanation would start them over. */
#row.calling > .again { display: none; }
.keys { display: flex; gap: 6px; }
.keys.end { margin-left: auto; }
button.key { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 42px; min-width: 46px; padding: 0 10px; touch-action: none; box-shadow: 0 0 0 1px var(--exa-rule), 0 3px 0 var(--exa-rule); }
button.key svg { width: 17px; height: 17px; margin: 0 -2px; }
button.key:active { transform: none; }
@media (max-width: 500px) { #row.padded #say { flex: 1 1 120px; text-align: left; } #row.padded > button { order: -1; } .keys { margin-right: auto; } .keys.end { margin-right: 0; } }
button.key.down { background: var(--exa-accent); color: var(--exa-on-accent); transform: translateY(2px); box-shadow: 0 0 0 1px var(--exa-accent), 0 1px 0 var(--exa-accent-press); }
[hidden] { display: none !important; }
`;

// Tauri adds its bridge to pages it loads, and browsers let WebRTC past a page's policy. A scene has no business
// with either; drop them before any scene code runs. (A frame made inside this one is a stranger to it, so it can't lend its own.)
const LOCK = `for (const k of ["__TAURI_INTERNALS__", "__TAURI__", "__TAURI_EVENT_PLUGIN_INTERNALS__", "ipc", "RTCPeerConnection", "webkitRTCPeerConnection"]) { try { delete window[k]; Object.defineProperty(window, k, { value: undefined }); } catch {} }`;

/** Inside a <script>, only "</script" and "<!--" can end or upset it. */
const inline = (js: string) => js.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

/** The whole page a scene runs in. */
export function framePage(code: string, boot: Boot, theme: string): string {
  // The code runs as its own script, so a mistake in it can't stop the runtime from reporting it.
  // sourceURL names it in stack traces: "scene:12" is line 12 of what the author wrote.
  const wrapped = `"use strict";(async (exa) => {${code}\n})(window.exa).catch((e) => setTimeout(() => { throw e; }));\n//# sourceURL=scene`;
  return `<!doctype html><html style="${theme.replace(/"/g, "&quot;")}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><style>${CSS}</style></head><body>
<svg id="stage" viewBox="0 0 ${boot.wide ? 800 : 500} 400" style="aspect-ratio:${boot.wide ? 2 : 1.25}" role="img" aria-label="Interactive picture"></svg><div id="over"></div><div id="row"><span id="say" role="status"></span></div>
<script>${LOCK}window.__EXA__=${inline(JSON.stringify(boot))};</script>
<script>${inline(core)}</script>
<script>${inline(shots)}</script>
<script>${inline(figure)}</script>
<script>${inline(walk)}</script>
<script>${inline(record)}</script>
<script>${inline(cases)}</script>
<script>${inline(input)}</script>
<script>${inline(plot)}</script>
<script>${inline(orbit)}</script>
<script>${inline(sound)}</script>
<script>${inline(flow)}</script>
<script>${inline(fluid)}</script>
<script>${inline(wrapped)}</script>
<script>window.__EXA_READY__()</script>
</body></html>`;
}

const TOKENS = [
  "text", "body", "ink", "muted", "faint", "axis", "grid", "rule", "surface", "stock", "raised", "hover",
  "accent", "on-accent", "accent-soft", "accent-press", "accent-2", "accent-2-soft", "ok", "ok-soft", "warn", "warn-soft", "cold", "cool", "warm", "hot",
  "hue-red", "hue-orange", "hue-yellow", "hue-green", "hue-teal", "hue-blue", "hue-purple", "hue-pink", "hue-black", "hue-brown", "hue-grey", "hue-gold", "hue-silver", "hue-copper", "hue-skin-light", "hue-skin-mid", "hue-skin-deep",
];

/** The window's colours now, as a style for the frame's root: a sandboxed page can't inherit them. */
export function themeOf(el: Element): string {
  const style = getComputedStyle(el);
  // A hue dark enough to write with is mud as the fill of a sun or a coin: scenes take its bright version where there is one.
  const set = TOKENS.map((t) => `--exa-${t}:${(style.getPropertyValue(`--exa-${t}-bright`) || style.getPropertyValue(`--exa-${t}`)).trim()}`);
  return `color-scheme:${style.colorScheme || "light"};${set.join(";")}`;
}

export const newKey = () => Math.random().toString(36).slice(2);
