// trigger.config.ts - FIXED FOR TRIGGER.DEV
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

  // ✅ IMPORTANT: Don't externalize puppeteer for Trigger.dev
  // Trigger.dev needs puppeteer bundled and will install Chrome via postinstall script
  build: {
    // Remove puppeteer from external - it needs to be bundled
    external: ["@sparticuz/chromium"], // Only exclude this as it's only for Vercel
  },

  dirs: ["./jobs"],
});