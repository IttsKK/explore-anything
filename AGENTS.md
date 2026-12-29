# Working on Explore Anything

Explore Anything is an MCP server plus a window. An agent asks for a lesson; the window draws it.

- `protocol/` schemas · `engine/` lesson logic, no I/O · `workspace/` the renderer (Svelte 5) · `kits/*` what lessons are drawn with · `server/` MCP tools and the browser window · `app/` the window and Mac shell · `installer/` the `explore-anything` command · `site/` + `gallery/` the public site.
- Check with `pnpm check` and `pnpm test`. For anything visible, look at it: `node scripts/shot.mjs <url> out.png` against `pnpm dev:web`, light and dark, wide and narrow.
- What agents are told about Explore Anything (`server/src/instructions.ts`, `guide.ts`, tool descriptions) has size limits that tests enforce. Change it only with a reason, then try it with a real agent: `node scripts/coverage.mjs`.
- Fix a problem where every lesson benefits, not in one lesson.
- Lesson text can come from strangers. Never render it as HTML.
- Kits start from a proven library where one exists, restyled to Explore Anything's theme. Colours come from `kits/core/src/theme`.
- Say what's true: numbers in docs and lessons need a source, and simplified models say they are.
