# Explore Anything

**Your AI can teach you anything.** Ask how something works, and about a minute later you're playing with it.

<a href="https://ittskk.github.io/explore-anything"><img src="docs/media/hero.webp" alt="Four Explore Anything lessons being played: picking a lock, cyclists drafting in a crosswind, damaging a QR code until it stops scanning, and a guided Rubik's Cube" width="100%"></a>

**[Play the lessons in your browser](https://ittskk.github.io/explore-anything)**, nothing to install.

**Not released yet.** The npm package and the Mac app download are on their way. Until then, you can run it from this repo.

## Try it from source

You need Node 22.20 or later and pnpm 10.

```sh
git clone https://github.com/IttsKK/explore-anything
cd explore-anything
pnpm install
pnpm --filter explore-anything... build
node installer/dist/cli.mjs setup --browser
```

That connects Explore Anything to the agents you already use, and lessons open in your browser. Restart your agent, then ask it something: *"How does lock picking work?"*

Setup adds Explore Anything to each agent you pick, and lets Claude Code and Codex use its tools without asking every time. No agent yet? Setup offers to install Claude Code (needs a paid Claude plan) or Codex (needs a ChatGPT plan that includes it). `node installer/dist/cli.mjs remove` undoes it.

## Things people wonder about

Click one to play it.

<table>
<tr>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/bowline/"><img src="gallery/bowline.jpg" alt=""><br>Teach me to tie a bowline</a></td>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/sailing/"><img src="gallery/sailing.jpg" alt=""><br>How does a boat sail against the wind?</a></td>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/rubiks-cube/"><img src="gallery/rubiks-cube.jpg" alt=""><br>Can you help me solve my Rubik's Cube?</a></td>
</tr>
<tr>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/autotune/"><img src="gallery/autotune.jpg" alt=""><br>How does autotune work?</a></td>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/traffic-jams/"><img src="gallery/traffic-jams.jpg" alt=""><br>Why do traffic jams form out of nowhere?</a></td>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/rocket-landing/"><img src="gallery/rocket-landing.jpg" alt=""><br>How do rockets land standing up?</a></td>
</tr>
<tr>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/quicksort/"><img src="gallery/quicksort.jpg" alt=""><br>How does quicksort work?</a></td>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/car-engine/"><img src="gallery/car-engine.jpg" alt=""><br>How does a car engine work?</a></td>
<td width="33%" valign="top"><a href="https://ittskk.github.io/explore-anything/play/wagon-wheel/"><img src="gallery/wagon-wheel.jpg" alt=""><br>Why do wheels look like they spin backwards on video?</a></td>
</tr>
</table>

AI agents wrote these. We picked them, and had to correct facts or wording in more than half of the gallery. A lesson you ask for hasn't had that check, and it can be wrong.

## What makes it different

- **You do the thing.** Set the pins, land the rocket, tie the knot, turn your own cube in front of the camera. The picture answers to what you do.
- **It's made for your question.** Your agent writes the lesson while you wait.
- **It lives in the agent you have.** Explore Anything adds no account, API key or chat box. When you go back to the conversation, your AI can see what you tried.
- **It's easy to pass on.** Record 15 seconds of yourself playing with a lesson and save it as a video or GIF, with your question on top.

## Works with

| Agent | |
|---|---|
| Claude Code | Tested the most |
| Codex | Tested |
| Hermes | Tested, [including on another computer](docs/remote-agents.md) |
| Cursor | Tested a little |
| Antigravity | Tested a little: it makes good lessons, but often answers in chat unless you ask for one |
| VS Code, Copilot CLI, Devin (was Windsurf), OpenClaw and others | Setup connects them. We haven't tried them ourselves: [tell us how it goes](https://github.com/IttsKK/explore-anything/issues/new) |

## How it works

Explore Anything is an MCP server and a window. Your agent plans the lesson and writes each step. For most questions it writes a small live scene from building blocks that already behave: fluids that flow around whatever is drawn, crowds, orbits, springs, sound. For some subjects it uses a kit with a real model behind it, like math, physics, camera or Rubik's Cube.

Explore Anything owns how everything looks and moves, runs scenes in a sandbox with no network, and sends problems back to the agent to fix.

Simulations are simplified models. If one is wrong, [tell us](https://github.com/IttsKK/explore-anything/issues/new?template=wrong.yml) and we'll try to fix it for every lesson like it.

Want to add a building block, a kit, or support for your agent? Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The offline icons are IconOven's round set, MIT, © 2026 Appic Marketing LLC (`kits/core/src/icons/LICENSE`). Rubik's Cube is its owner's trademark; this project has no connection with them.
