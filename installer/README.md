# Explore Anything

**Your AI can teach you anything.** Ask how something works, and about a minute later you're playing with it.

```sh
npx explore-anything setup
```

Setup connects Explore Anything to the AI agents on your computer (untick any you don't want), and lets Claude Code and Codex use its tools without asking every time. No agent yet? Setup offers to install Claude Code (needs a paid Claude plan) or Codex (needs a ChatGPT plan that includes it). Restart yours, then ask it something: *"How does lock picking work?"*

[Play some lessons in your browser](https://ittskk.github.io/explore-anything), nothing to install.

Lessons open in your browser. A small Mac app is on its way. Needs Node 22.20 or later.

- `npx explore-anything status` shows what's connected.
- `npx explore-anything remove` disconnects your agents (`--purge` also removes the app and saved lessons).
- `npx explore-anything mcp` runs the MCP server itself, for a client you set up by hand.

Source, gallery and issues: [github.com/IttsKK/explore-anything](https://github.com/IttsKK/explore-anything)
