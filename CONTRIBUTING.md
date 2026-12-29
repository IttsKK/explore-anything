# Helping out

The most useful thing you can do is use Explore Anything on something you know well and tell us what it got wrong. [Report a lesson](https://github.com/IttsKK/explore-anything/issues/new?template=wrong.yml) with its link and we can replay exactly what you saw.

## Send in a lesson

Made a good one? [Paste its link](https://github.com/IttsKK/explore-anything/issues/new?template=lesson.yml) and we'll add it to the [gallery](gallery). No pull request needed.

If you'd rather open one:

```sh
pnpm gallery add "<the lesson's link>" --id boomerang --question "Why does a boomerang come back?" --by yourname
pnpm gallery shots boomerang
```

We play every lesson and check its facts before it goes in.

## Change the code

You need Node 22.20 or later and pnpm 10. Rust too, but only for the Mac app.

```sh
pnpm install
pnpm dev:web     # the lesson window: localhost:1420/?view=demo
pnpm test
pnpm check
```

[docs/development.md](docs/development.md) says what each package does and how to try your change with a real agent.

Good places to start:

- **An agent we haven't tested.** Run setup with Cursor, Gemini CLI, VS Code or another one, ask it something, and tell us what happened.
- **Windows and Linux.** Lessons open in the browser there, and few people have tried it.
- **A building block for live scenes** (`kits/scene/src/live/runtime`). One good block, like the fluid that flows around whatever is drawn, improves every lesson that needs it.
- **A kit**, when a subject needs a real model behind it. [docs/kits/authoring.md](docs/kits/authoring.md) covers when that's worth it.

For anything big, open an issue first so we can agree on the shape before you spend a weekend on it.

Your contributions are under the [MIT license](LICENSE).
