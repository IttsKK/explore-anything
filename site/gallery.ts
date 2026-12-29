import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";
import project from "../protocol/src/project.json" with { type: "json" };

/**
 * The gallery: every gallery/<id>.json, in gallery/order.json's order (others after, by name).
 * Each gets a page of its own, /play/<id>/, with its own preview card, so a link to one lesson
 * shows that lesson's picture wherever it's pasted. No server: it's all files.
 */
export interface Listed {
  id: string;
  question: string;
  title: string;
  by?: string;
}

const dir = resolve(import.meta.dirname, "../gallery");
const read = (file: string) => JSON.parse(readFileSync(join(dir, file), "utf8"));

function list(): Listed[] {
  const order = read("order.json") as string[];
  const at = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "order.json")
    .map((f) => f.slice(0, -5))
    .sort((a, b) => at(a) - at(b) || a.localeCompare(b))
    .map((id) => {
      const { question, by, lesson } = read(`${id}.json`);
      return { id, question, title: lesson.title, ...(by ? { by } : {}) };
    });
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function card(html: string, page: { title: string; description: string; path: string; image: string }): string {
  const tags = [
    `<title>${escape(page.title)}</title>`,
    `<meta name="description" content="${escape(page.description)}" />`,
    `<link rel="canonical" href="${project.site}${page.path}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escape(page.title)}" />`,
    `<meta property="og:description" content="${escape(page.description)}" />`,
    `<meta property="og:url" content="${project.site}${page.path}" />`,
    `<meta property="og:image" content="${project.site}${page.image}" />`,
    // Until the release, search engines are asked to leave the site out. Links to it work either way.
    ...(project.published ? [] : [`<meta name="robots" content="noindex" />`]),
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  return html.replace(/<title>.*?<\/title>/, tags.join("\n    "));
}

const HOME = { title: "Explore Anything: your AI can teach you anything", description: "Ask your AI how something works and it opens a picture you can play with, made for your question. Free and open source.", path: "/", image: "/images/card.jpg" };
const SHARED = { title: "A lesson made with Explore Anything", description: "Someone asked their AI a question and got something to play with. Open it, no install needed.", path: "/play/", image: "/images/card.jpg" };
const ofLesson = (l: Listed) => ({ title: l.question, description: `${l.title}. Play with it in your browser, made by AI with Explore Anything.`, path: `/play/${l.id}/`, image: `/images/${l.id}.jpg` });

export function gallery(): Plugin {
  const virtual = "virtual:gallery";
  return {
    name: "exa-gallery",
    resolveId: (id) => (id === virtual ? `\0${virtual}` : undefined),
    load: (id) => (id === `\0${virtual}` ? `export default ${JSON.stringify(list())}` : undefined),
    transformIndexHtml: (html, { path }) => card(html, path.includes("/play") ? SHARED : HOME),
    configureServer(server) {
      const base = server.config.base;
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]!.replace(base, "/");
        const file = /^\/(?:lessons|images)\/([\w-]+\.(?:json|jpg))$/.exec(path)?.[1];
        if (file && existsSync(join(dir, file))) {
          res.setHeader("content-type", file.endsWith("json") ? "application/json" : "image/jpeg");
          return res.end(readFileSync(join(dir, file)));
        }
        if (/^\/play\/[\w-]*\/?$/.test(path)) req.url = `${base}play/index.html`;
        next();
      });
    },
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const emit = (fileName: string, source: string | Uint8Array) => this.emitFile({ type: "asset", fileName, source });
        const play = bundle["play/index.html"];
        if (play?.type !== "asset") return this.error("play/index.html wasn't built");
        const page = String(play.source).replace(/<title>[\s\S]*summary_large_image" \/>/, "<title></title>");
        const all = list();
        for (const lesson of all) {
          emit(`play/${lesson.id}/index.html`, card(page, ofLesson(lesson)));
          emit(`lessons/${lesson.id}.json`, JSON.stringify(read(`${lesson.id}.json`).lesson));
          const image = join(dir, `${lesson.id}.jpg`);
          if (!existsSync(image)) this.error(`gallery/${lesson.id}.jpg is missing: pnpm gallery shots ${lesson.id}`);
          emit(`images/${lesson.id}.jpg`, readFileSync(image));
        }
        if (existsSync(join(dir, "card.jpg"))) emit("images/card.jpg", readFileSync(join(dir, "card.jpg")));
        if (project.published) emit("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", ...all.map((l) => `/play/${l.id}/`)].map((p) => `  <url><loc>${project.site}${p}</loc></url>`).join("\n")}\n</urlset>\n`);
        emit(".nojekyll", "");
      },
    },
  };
}
