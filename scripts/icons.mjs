// Builds Explore Anything's offline icon set from IconOven (MIT, Appic Marketing LLC, via @iconify-json/iconoven):
// the round style only, without software and screen icons (files, charts, chat, cursors) or
// variants that only add a badge (-check, -plus, -off…) to an icon that's already there,
// so what ships is the real world: machines, buildings, nature, the body, tools, vehicles.
//
//   node scripts/icons.mjs <path to @iconify-json/iconoven/icons.json>
//
// Writes kits/core/src/icons/shards/<first letter>.json ({ name: d } or { name: [d, heavy d] }, on a
// 24 grid, strokes 1.5 wide and 2 for the heavy part) and names.json (sorted names, for search).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = process.argv[2];
if (!src) throw new Error("Give the path to @iconify-json/iconoven/icons.json");
const set = JSON.parse(readFileSync(src, "utf8"));
const out = join(import.meta.dirname, "../kits/core/src/icons");

/** Icons about screens and software, not things: their first word. */
const SCREEN = new Set(
  "file files folder folders chart user users avatar face message messages chat mail inbox document documents text layout window windows code git ci pagination dropdown gif emoji align cursor tab tabs toggle list bookmark badge download upload share calendar currency ai podcast caption page regex sort filter app apps browser api database server cloud-upload menu modal sidebar column columns row rows grid table-of contents qr barcode hashtag at password login logout sign-in sign-out spreadsheet slides note notes clipboard copy paste cut undo redo zoom search shopping cart receipt invoice wallet ticket coupon discount tag tags subscribe unsubscribe notification bell inbox send reply forward call contact contacts id social like dislike thumb comment comments vote poll rating review star stars trophy medal crown creator influencer streaming stream live record play pause stop skip rewind fast shuffle repeat volume speaker playlist album music mic video videos camera-off film movie tv screen monitor laptop desktop tablet phone smartphone mobile device devices keyboard mouse printer scanner usb wifi bluetooth signal network router ethernet cable plug-in sim chip cpu tpu gpu memory ram ssd hdd disk drive storage backup sync refresh reload loading spinner progress dashboard widget component components plugin extension terminal command console bug debug test tests build deploy release version branch merge commit pull push fork repo repository".split(" "),
);
/** Words that make any icon about software, data or screens, wherever they come in the name. */
const SOFTWARE = new Set("file files chart charts prompt script verify vulnerability phishing malware cyber xss sql api json yaml html css csv pdf xml login password ui ux app apps web website inbox email emoji react reaction face token model dataset training inference bot chatbot llm gpt pixel cursor click tap swipe scroll layout wireframe kanban sprint backlog trust shot quantization firewall encryption decrypt encrypt hacker spam captcha cookie cache".split(" "));
/** Endings that only add a badge or a state to another icon. */
const VARIANT = new Set("off check plus x minus search settings alert edit share download upload star heart ai clock pin sync question info warning error block link dashed add remove slash lock unlock time arrow up down left right open closed refresh dot dots circle square cog gear bolt shield eye".split(" "));
/** Brand marks and symbols that aren't things. */
const BRAND = /(^|-)(kubernetes|npm|mcp|docker|github|gitlab|figma|slack|discord|whatsapp|linkedin|youtube|tiktok)(-|$)/;
const NOT = /^(bitcoin|visa|registered|copyright|trademark|4k|8k|hd|abc|number|letter|math|percent|plus|minus|equal|divide|multiply|arrow|arrows|chevron|chevrons|caret|corner|corners|more|dots|ellipsis|hamburger|kebab|max|min)(-|$)|^swastika/;

const f = (n) => String(Math.round(Number(n) * 100) / 100);
/** Path data with every number rounded; arc flags (one digit each, often run together: "a2 2 0 011 1") kept as they are. */
function num(d) {
  const out = [];
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)/g;
  let cmd = "";
  let i = 0;
  let pos = 0;
  while (pos < d.length) {
    re.lastIndex = pos;
    const m = re.exec(d);
    if (!m) break;
    if (m[1]) {
      cmd = m[1];
      i = 0;
      out.push(cmd);
      pos = re.lastIndex;
      continue;
    }
    const k = i % 7;
    if ((cmd === "a" || cmd === "A") && (k === 3 || k === 4)) {
      // A flag is one character: take just it, so "011" reads as 0, 1, then 1.
      const at = d.slice(m.index).search(/[01]/);
      out.push(d[m.index + at]);
      pos = m.index + at + 1;
    } else {
      out.push(f(m[2]));
      pos = re.lastIndex;
    }
    i++;
  }
  return out.join(" ").replace(/ ?([A-Za-z]) ?/g, "$1").replace(/ -/g, "-");
}
const attr = (el, name) => (el.match(new RegExp(`\\s${name}="([^"]*)"`)) ?? [])[1];

function toPath(tag, el) {
  // Each element starts afresh: a leading relative move is from the origin, so it becomes absolute once paths are joined.
  if (tag === "path") return num(attr(el, "d")).replace(/^m/, "M");
  if (tag === "circle") {
    const [cx, cy, r] = ["cx", "cy", "r"].map((k) => Number(attr(el, k)));
    return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
  }
  if (tag === "rect") {
    const [x, y, w, h] = ["x", "y", "width", "height"].map((k) => Number(attr(el, k) ?? 0));
    const r = Math.min(Number(attr(el, "rx") ?? attr(el, "ry") ?? 0), w / 2, h / 2);
    if (!r) return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
    const a = (dx, dy) => `a${f(r)} ${f(r)} 0 0 1 ${f(dx)} ${f(dy)}`;
    return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}${a(r, r)}v${f(h - 2 * r)}${a(-r, r)}h${f(-(w - 2 * r))}${a(-r, -r)}v${f(-(h - 2 * r))}${a(r, -r)}z`;
  }
  throw new Error(`Unexpected <${tag}>`);
}

/** One icon's strokes as [normal d, heavy d], or undefined for one we can't draw as plain strokes. */
function strokes(body) {
  if (/<mask|<use|transform=|fill="(?!none)/.test(body)) return undefined;
  const groupWidth = attr(body.match(/<g[^>]*>/)?.[0] ?? "", "stroke-width") ?? "1.5";
  const parts = { normal: [], heavy: [] };
  for (const m of body.matchAll(/<(path|circle|rect)\b([^>]*)\/?>/g)) {
    const width = attr(m[2], "stroke-width") ?? groupWidth;
    if (attr(m[2], "stroke") === "none") continue;
    parts[width === "2" ? "heavy" : "normal"].push(toPath(m[1], m[2]));
  }
  if (!parts.normal.length && !parts.heavy.length) return undefined;
  const d = parts.normal.join("");
  return parts.heavy.length ? [d, parts.heavy.join("")] : d;
}

const all = Object.keys(set.icons).filter((k) => !k.endsWith("-sharp"));
const have = new Set(all);
const keep = all.filter((name) => {
  const words = name.split("-");
  if (SCREEN.has(words[0]) || NOT.test(name) || BRAND.test(name) || words.some((w) => SOFTWARE.has(w))) return false;
  // A variant whose plain icon is there too: drop the variant.
  if (words.length > 1 && VARIANT.has(words.at(-1)) && (have.has(words.slice(0, -1).join("-")) || words.at(-1) === "off")) return false;
  return true;
});

const paths = {};
for (const name of keep.sort()) {
  const d = strokes(set.icons[name].body);
  if (d) paths[name] = d;
}
// People who ask for a bolt mean lightning; the set's own is the kind with a nut.
paths.bolt = "M13.25 2.75L5.5 13.25h5.75L10.25 21.25L18.5 10.5h-6.25z";
const names = Object.keys(paths);
// One file per first letter, so a drawing loads only the few it uses.
rmSync(join(out, "shards"), { recursive: true, force: true });
mkdirSync(join(out, "shards"));
const shards = {};
for (const name of names) (shards[name[0]] ??= {})[name] = paths[name];
for (const [letter, part] of Object.entries(shards)) writeFileSync(join(out, "shards", `${letter}.json`), JSON.stringify(part));
writeFileSync(join(out, "names.json"), JSON.stringify(names));
const loaders = Object.keys(shards).map((l) => `  ${l}: () => import("./shards/${l}.json"),`).join("\n");
writeFileSync(
  join(out, "shards.ts"),
  `// Generated by scripts/icons.mjs: one lazy chunk per first letter.\nexport type IconStrokes = string | [string, string];\nexport const SHARDS: Record<string, () => Promise<{ default: unknown }>> = {\n${loaders}\n};\n`,
);
const bytes = (o) => Buffer.byteLength(JSON.stringify(o));
console.log(`${names.length} of ${all.length} round icons in ${Object.keys(shards).length} shards: ${bytes(paths)} bytes of paths, names.json ${bytes(names)} bytes`);
