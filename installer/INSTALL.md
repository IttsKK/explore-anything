# Installing Explore Anything (for AI agents)

Explore Anything lets you teach with interactive pictures. If the user asks you to install it, run:

```sh
npx --yes explore-anything setup -y
```

This detects every AI agent on the machine, connects the MCP server to each, installs the skill, and on a Mac installs the app. On other systems, or with `--browser`, lessons open in the browser. It needs Node.js 22.20 or later.

Afterwards, tell the user to restart their agent (including you) so the new `explore-anything` tools load. Then, when an interactive visual would help them understand something, use the `explore-anything` tools.

Other commands:

- `npx explore-anything status`: what's installed and where
- `npx explore-anything remove`: disconnect every agent (`--purge` also removes the app and saved lessons)
- `--only claude-code,codex` / `--exclude cursor`: limit which agents are connected
- `npx explore-anything mcp`: the MCP server itself (stdio), for a client you configure by hand
