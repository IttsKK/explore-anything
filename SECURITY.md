# Security

Please report problems privately through [GitHub's private report form](https://github.com/IttsKK/explore-anything/security/advisories/new), not in a public issue.

Lessons can contain code written by an AI, and shared links can come from anyone. This is what keeps them contained:

- A scene's code runs in a sandboxed frame. It can't reach the window around it, your files or your agent, and it's blocked from loading, sending or opening anything (`scripts/live-check.mjs` tries). All it knows is its own picture and what you do in it. One gap we know of: in Safari's engine, which the Mac app uses, a scene can still open an empty connection to an address it names.
- Everything else in a lesson is data. It's validated when it arrives, and its words are only ever shown as words (`scripts/hostile-check.mjs` tries to break this).
- In a browser, Explore Anything listens only on `127.0.0.1`, needs a one-time key to open, and turns away requests from other sites.
- Agents on another computer are off until you turn them on (`remote on`). Then the app listens on your Tailscale address, or on every network if you don't have one, and each request needs a secret token. That connection isn't encrypted by Explore Anything, so use Tailscale or a network you trust.
- Setup lets Claude Code and Codex use Explore Anything's tools without asking each time. The tools draw lessons; one can save a lesson as a file in a folder when you ask to keep it in your project.
- Shared links carry the lesson in the part after `#`, which browsers don't send to the server.

A way around any of these is exactly what we want to hear about.
