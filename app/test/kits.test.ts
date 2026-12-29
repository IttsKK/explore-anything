import { describe, expect, it } from "vitest";
import builtins from "../../protocol/src/builtins.json";
import { builtinLoaders } from "../src/kits.ts";

const uiModules = import.meta.glob("../../kits/*/src/ui.ts");
const load = async () => ({ default: {} as never });

describe("built-in kits", () => {
  it("every id in the catalogue has a ui module", () => {
    const { missing, loaders } = builtinLoaders(uiModules, builtins);
    expect(missing).toEqual([]);
    expect(Object.keys(loaders)).toHaveLength(builtins.length);
  });

  it("keeps catalogue order, ignores unregistered kits, and reports a missing one", () => {
    const modules = { "../../kits/flow/src/ui.ts": load, "../../kits/math/src/ui.ts": load, "../../kits/extra/src/ui.ts": load };
    const { loaders, missing } = builtinLoaders(modules, ["math", "flow", "camera"]);
    expect(Object.keys(loaders)).toEqual(["../../kits/math/src/ui.ts", "../../kits/flow/src/ui.ts"]);
    expect(missing).toEqual(["camera"]);
  });
});
