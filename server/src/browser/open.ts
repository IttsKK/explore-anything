import { spawn } from "node:child_process";

/**
 * Opens an address in the learner's own browser, and says so if it couldn't: a server or container
 * often has none. EXPLORE_BROWSER_CMD overrides the program (tests, unusual setups).
 */
export function openBrowser(url: string, failed: () => void = () => {}): void {
  const [command, args] = opener(process.platform, url, process.env.EXPLORE_BROWSER_CMD, !!process.env.WSL_DISTRO_NAME);
  // Windows runs a .cmd or .bat only through its shell, which needs the address in quotes.
  const script = process.platform === "win32" && /\.(cmd|bat)$/i.test(command);
  let child;
  try {
    child = script
      ? spawn(`"${command}"`, args.map((a) => `"${a}"`), { shell: true, detached: true, stdio: "ignore", windowsHide: true })
      : spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
  } catch {
    // Some failures come at once rather than as an event; either way the user gets the address instead.
    return void setImmediate(failed);
  }
  child.on("error", failed);
  // rundll32's exit code means nothing.
  if (!command.startsWith("rundll32")) child.on("exit", (code) => { if (code) failed(); });
  child.unref();
}

export function opener(platform: string, url: string, override?: string, wsl = false): [string, string[]] {
  if (override) return [override, [url]];
  if (platform === "darwin") return ["open", [url]];
  // Not `start`, which would read the & in an address as the end of the command. In WSL the
  // browser is on the Windows side, which reaches this address too.
  if (platform === "win32" || wsl) return [wsl ? "rundll32.exe" : "rundll32", ["url.dll,FileProtocolHandler", url]];
  return ["xdg-open", [url]];
}
