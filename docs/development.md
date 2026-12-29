# Developing Explore Anything

Requires Node ≥ 22.20, pnpm 10, and Rust (for the desktop app).

```sh
pnpm install
pnpm test          # unit tests
pnpm check         # type checks across packages
pnpm dev:web       # the renderer in a browser: ?view=demo (scripted) or ?view=gallery&kit=math
pnpm dev:site      # the public site
pnpm dev:app       # the desktop app (Tauri)
pnpm try           # build everything and run the real `npx explore-anything setup` against it
pnpm try:reset     # undo everything `try` installed
```

`pnpm try` changes your real agent configs, exactly as a new install would. To test with a real agent without installing anything, run `node server/scripts/hub.mjs`, open the page it prints, then `node server/scripts/agent.mjs "your question"`.

| Package | What it is |
|---|---|
| `protocol/` | Shared schemas and types |
| `engine/` | Workspace logic: validation, layout, transactions, bindings, safe expressions |
| `workspace/` | The workspace renderer (Svelte), independent of where it runs |
| `kits/*` | The learning kits; `kits/core` is what every kit builds on |
| `server/` | The MCP server: the tools your AI calls |
| `app/` | The desktop app (Tauri) |
| `installer/` | The `explore-anything` command |
| `site/` | The public site: the gallery, and the page that plays shared links |
| `gallery/` | Picked lessons, one JSON file and one picture each |

## Ask it something

From a checkout with dependencies installed, run `pnpm dev:web` and [open the four-stroke example](http://localhost:1420/?view=demo&lesson=four-stroke&auto=1). Compare 90° and 450°. The piston is descending in both cases. Check which valve is open.

For a fresh lesson, use a signed-in Claude Code installation with access to Sonnet 5.5. This consumes model usage. Run the following from the repo root.

```sh
pnpm ask "I ride a motorbike. Why does the piston go down twice if only one stroke gives power?"
```

The command builds the local server, starts or reuses the dev app and opens a private session on macOS. The agent starts when the page connects. Leave the terminal running while you explore. Press Ctrl+C when finished. Each trial stores its own workspace under `~/.exa-trial-*`. It leaves your installed Explore Anything configuration alone.

## Generate from scratch

Run `pnpm demo` to list questions or `pnpm demo league` to launch one. This uses the same local session as `pnpm ask` with showcase recipes, installed recipes and technique steps disabled. The agent receives the question and can inspect kit APIs and their component examples. Each run uses model credits and generates a new lesson.

For repeatable review, start `pnpm dev:web` and run the following in another terminal. Pick a new tag each time to keep earlier drafts.

```sh
FROM_SCRATCH=1 TAG=review01 MODEL=claude-sonnet-5-5 MAX_RUNS=2 node scripts/coverage.mjs league moonshot
node scripts/demo-check.mjs kits/*/review/lessons/review01-*.json
```

Inspect the contact sheets and logs in `.coverage`. The offline check samples control settings and reports how many distinct component states they produce. Review the actual motion and explanation against the criteria in `docs/kits/demos.json` before promoting any draft.

## Checks beyond the tests

These drive a hidden browser. The first two need `pnpm dev:web` running.

```sh
node scripts/live-check.mjs       # plays every example scene and looks for errors and stalls
node scripts/hostile-check.mjs    # puts HTML and formulas everywhere a lesson has text
node scripts/site-check.mjs       # builds the site and plays every page, desktop and phone
node scripts/install-check.mjs    # after pnpm build: installs like a new user, into an empty home
```

How releases work is in [`releasing.md`](releasing.md).
