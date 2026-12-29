import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { approveCodexTools } from "../src/codex.ts";
import { scratch } from "../../test/scratch.ts";

describe("Codex tool approval", () => {
  it("adds the approval line to Explore Anything's section only, once", () => {
    const file = join(scratch("codex"), "config.toml");
    writeFileSync(file, 'model = "x"\n\n[mcp_servers.explore-anything]\ncommand = "node"\n\n[mcp_servers.other]\ncommand = "y"\n');
    approveCodexTools(file);
    approveCodexTools(file);
    const text = readFileSync(file, "utf8");
    expect(text.match(/default_tools_approval_mode/g)).toHaveLength(1);
    expect(text).toMatch(/\[mcp_servers\.explore-anything\]\ndefault_tools_approval_mode = "approve"\ncommand = "node"/);
    expect(text).toMatch(/\[mcp_servers\.other\]\ncommand = "y"/);
  });
});
