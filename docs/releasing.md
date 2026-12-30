# Releasing

## Once, before the first release

1. Make the GitHub repo and check `protocol/src/project.json` names it and its site. Everything else reads that file, except `installer/package.json`, `server.json`, `plugin/` and the Markdown files; `pnpm release:check` tells you which still disagree.
2. In the repo's settings: Pages, source "GitHub Actions". Security, turn on private vulnerability reporting. Social preview, upload `gallery/card.jpg`.
3. For the Mac app (a release can go out without it: lessons open in the browser until then), add the repository secrets for signing it: `APPLE_CERTIFICATE` (the Developer ID certificate as a base64 .p12), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_API_ISSUER`, `APPLE_API_KEY` (the key's ID) and `APPLE_API_KEY_P8` (the key file's text). Then set `"macApp": true` in `protocol/src/project.json` and say so in both READMEs.
4. On npmjs.com, in the settings of `explore-anything`, add a trusted publisher: this repo, workflow `release.yml`. npm drops it if nothing is published within two days, so do this last.
5. Set `"published": true` in `protocol/src/project.json`. That turns on share links and the "Copy link" buttons. It also puts the install command on the site and lets search engines list it; until then its pages say `noindex`.

## Every release

1. Set the version in `installer/package.json`, `app/src-tauri/tauri.conf.json`, `server.json` and `plugin/.claude-plugin/plugin.json`, and add it to `CHANGELOG.md`.
2. `pnpm release:check`, then `pnpm build && node scripts/install-check.mjs`, `node scripts/site-check.mjs`, and with `pnpm dev:web` running, `node scripts/live-check.mjs`, `node scripts/hostile-check.mjs` and `node scripts/clip-check.mjs`; with `pnpm dev:site` running, `node scripts/phone-check.mjs`.
3. `git tag v0.1.0 && git push --tags`. The workflow signs the app, publishes the release and then npm.
4. `npx explore-anything@latest setup` on a computer that has never had Explore Anything, and `node scripts/site-check.mjs --live`.
5. For the MCP registry: `mcp-publisher login github`, then `mcp-publisher publish`.
