import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const GAME = "src/game/**/*.spec.ts";
const HOOKS = fileURLToPath(
  new URL("./scripts/vitest-hooks.mjs", import.meta.url),
);

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: {
          name: "game",
          include: [GAME],
          execArgv: ["--import", HOOKS],
          experimental: { viteModuleRunner: false },
        },
      },
      {
        extends: true,
        test: {
          name: "app",
          include: ["src/**/*.spec.ts", "scripts/**/*.spec.ts"],
          exclude: [GAME],
        },
      },
    ],
  },
});
