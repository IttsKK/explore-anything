# Installing Explore Anything (for ChatGPT)

The person who gave you this folder wants Explore Anything installed: it lets you answer with interactive pictures. They may not know what a terminal is, so do every step yourself and don't ask them to type commands. Everything needed is in this folder; nothing has to be downloaded.

1. Find Node.js 22.20 or later. The ChatGPT app has its own.
   - Mac: `/Applications/ChatGPT.app/Contents/Resources/node`
   - Windows: look for `node.exe` inside the ChatGPT app's own `resources` folder. If that folder is under `WindowsApps`, copy `node.exe` to `%USERPROFILE%\.explore-anything\bin\node.exe` and use the copy, because the app's folder changes with every update.
   - A `node` already on the computer works too, if it's new enough.
2. From this folder, run this with that Node:

   ```
   <node> node_modules/explore-anything/dist/cli.mjs setup --browser --only codex -y
   ```

   It writes to `~/.codex` and `~/.explore-anything` in their home folder, so ask for permission to do that if you need it. "codex" is right: the ChatGPT app shares that settings file.
3. If it says "Explore Anything is installed!", tell them to quit ChatGPT fully, open it again, start a new chat of the same kind as this one, and ask "How does lock picking work?" A picture opens in their browser.

If something fails, show them the exact error so they can send it back.

To remove it: the same command with `remove` in place of `setup --browser --only codex -y`.
