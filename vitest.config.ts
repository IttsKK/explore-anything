import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{protocol,engine,workspace,server,installer,app,kits/*}/test/**/*.test.ts", "test/**/*.test.ts"],
    // The first test in a file also pays for loading every kit, which a busy computer does slowly.
    testTimeout: 20_000,
    setupFiles: ["./vitest.setup.ts"],
  },
});
