# Installing Explore Anything

For the AI agent reading this: the person who opened this folder wants Explore Anything installed. It lets you answer with interactive pictures. They may not know what a terminal is, so do each step yourself and don't ask them to type commands. The program and everything it depends on is in this folder.

1. Find Node.js 22.20 or later: try `node --version` first. If that's missing or older:
   - In the ChatGPT app on a Mac, use its own: `/Applications/ChatGPT.app/Contents/Resources/node`
   - In the ChatGPT app on Windows, look for `node.exe` inside the app's `resources` folder. If that's under `WindowsApps`, copy it to `%USERPROFILE%\.explore-anything\bin\node.exe` and use the copy, because the app's folder changes with every update.
   - Otherwise tell them it needs Node, and offer to put the current LTS version from nodejs.org in `.explore-anything/node` in their home folder. Check the download against the SHASUMS256.txt beside it.
2. From this folder, run the line for the app you're in, with that Node:
   - Claude Code, in a terminal or the Claude app: `node node_modules/explore-anything/dist/cli.mjs setup --browser --only claude-code -y`
   - Codex or ChatGPT: `node node_modules/explore-anything/dist/cli.mjs setup --browser --only codex -y`

   It adds Explore Anything to that app's settings, lets its tools run without asking each time, and keeps its files in `.explore-anything` in their home folder. Ask for permission to write there if you need it.
3. If it says "Explore Anything is installed!", tell them to quit this app fully, open it again, start a new conversation, and ask "How does lock picking work?" A picture opens in their browser after about a minute. Say to keep this folder or its zip, because that's how it's removed.

If something fails, show them the exact error so they can send it back. If you can't run commands on their computer, say so: they need Claude Code, or a Codex or Work chat that runs on this computer.

To remove it: the same command with `remove` in place of `setup --browser --only ... -y`. `npx explore-anything` doesn't work yet, so don't suggest it.
