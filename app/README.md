# @explore/app

The Explore Anything desktop app: a thin Tauri shell around the host-agnostic workspace renderer.

```
src-tauri/src/
  lib.rs        setup only: plugins, commands, lifecycle
  bridge.rs     local WebSocket for MCP servers (~/.explore-anything/runtime.json)
  router.rs     session/workspace → window routing, pending requests
  windows.rs    window creation and placement
  store.rs      ~/.explore-anything: workspaces, settings, install record
  commands.rs   commands the webviews call
src/
  main.ts       picks a view: home | workspace | demo
  views/        Home (quiet home) and WorkspaceWindow
  hosts/        Tauri and browser adapters for the renderer and API
  dev/          browser demo harness (?view=demo)
```

## Run

- `pnpm --filter @explore/app dev` → open http://localhost:1420/?view=demo (browser harness; add `&theme=light`) or `?view=home`.
- `pnpm --filter @explore/app tauri dev` → the real app. Launch with `--background` to start without the home window.
- `pnpm --filter @explore/app tauri build --bundles app` → `<cargo target dir>/release/bundle/macos/Explore Anything.app` (`src-tauri/target` unless `CARGO_TARGET_DIR` is set).

## Bridge

On start the app binds `127.0.0.1:0` and writes `~/.explore-anything/runtime.json` `{port, token, pid, version}` (removed on exit).
Clients connect to `ws://127.0.0.1:{port}/?token={token}` without an `Origin` header and send `{id, body: Request}`;
the app replies `{id, body: Response}`. `ping` and `list_lessons` (every saved document) are answered by Rust.
`open_workspace` routes by `body.session` (reusing that session's window); every other op routes by `body.workspace`
to the window showing it. A lesson no window shows answers `not_found` with how to reopen it (open_lesson with its
`workspace`): only open_workspace and home open windows. A request goes to its window alone (a `WebviewWindow` event
target on both sides), only that window can answer it, and a page answers each request id once. Requests wait for the
window to signal ready; unanswered requests fail with `unavailable` after 30s.

Opening the app yourself (not with `--background`, as agents launch it) shows home: your lessons and settings.
