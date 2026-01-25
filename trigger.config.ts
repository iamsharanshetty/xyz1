// trigger.config.ts - COMPLETE FIX
import { defineConfig } from "@trigger.dev/sdk/v3";

export default defineConfig({
  project: "proj_muyfbiwgxfdatxvnpqht",
  runtime: "node",
  logLevel: "log",
  maxDuration: 3600,
  retries: {
    enabledInDev: true,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      factor: 2,
      randomize: true,
    },
  },

  build: {
    external: ["@sparticuz/chromium"],
  },

  // ✅ CRITICAL FIX: Set environment variable to ensure postinstall runs in container
  // This makes the postinstall script run in the RUNTIME container, not just BUILD
  deploy: {
    env: {
      PUPPETEER_SKIP_DOWNLOAD: "false",
    },
  },

  dirs: ["./jobs"],
});