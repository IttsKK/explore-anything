# Agents on another computer

## Hermes and OpenClaw

Run setup on the computer where lessons should open. Connect both machines to Tailscale first. Interactive setup lists saved Hermes Desktop SSH connections and OpenClaw's `gateway.remote.sshTarget` in `~/.openclaw/openclaw.json` (plain JSON). Select the remote machine explicitly. Unattended setup skips saved hosts by default.

From a built checkout, use one of these commands. Replace the host with an SSH alias or `user@host`.

```sh
node installer/dist/cli.mjs setup
node installer/dist/cli.mjs setup --hermes agent-box
node installer/dist/cli.mjs setup --openclaw user@host
```

Add `--dry-run` to preview an explicit target without contacting it. Setup requires SSH access, Node 22.20+, npm and the agent on the remote machine. It transfers this build, installs dependencies and configures the selected agent.

Explore Anything listens on your computer’s Tailscale address for lesson requests from paired agents. Setup leaves your Tailscale settings unchanged.

On macOS, pairing starts Explore Anything in the background now and at login. Closing a window is fine.

If you quit Explore Anything, an SSH-paired agent can still write a new lesson. Open the returned `explore-anything://open/…` link on the paired Mac. If the chat client filters custom links, paste the URL into Safari. The Mac fetches the lesson over SSH on first open, so the box must be reachable then. Subsequent opens use the local copy and preserve progress.

Drafts are stored under `~/.explore-anything/remote/drafts` on the box until a successful live follow-up. Manual `--connect` setups still require the app to be running.

Restart Hermes after setup. If tools are still missing in Hermes Desktop, select the remote box, open **Capabilities → MCP servers**, and toggle **explore-anything** off and back on to reload tools. For OpenClaw, restart the gateway.

To revoke all remote access, run `node installer/dist/cli.mjs remote off`. This leaves the remote installation in place.

## By hand

For any other agent on another computer:

```sh
npx explore-anything remote on                          # on your computer, with Explore Anything: prints the next command
npx explore-anything setup --connect "ws://…?token=…"   # on the agent's computer
```

The other computer needs to reach yours directly: on the same network, or both on a VPN like [Tailscale](https://tailscale.com) (Explore Anything listens only on your Tailscale address when you have one; without one it listens on every network you join, protected by the token but not encrypted). Keep Explore Anything open on your computer. `npx explore-anything remote off` cuts every connected agent off.
