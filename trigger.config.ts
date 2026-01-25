// trigger.config.ts
import { defineConfig } from "@trigger.dev/sdk/v3";
import { execSync } from "child_process";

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

    // ✅ Install Chrome using build extension
    extensions: [
      {
        name: "puppeteer-chrome",
        onBuildStart: async () => {
          console.log("📦 Installing Chrome for Puppeteer...");
          try {
            execSync("npx puppeteer browsers install chrome", {
              stdio: "inherit"
            });
            console.log("✅ Chrome installed successfully");
          } catch (error) {
            console.error("❌ Failed to install Chrome:", error);
            throw error;
          }
        },
      },
    ],
  },

  dirs: ["./jobs"],
});