import * as fs from 'fs';
import * as path from 'path';
import { logger } from "@/lib/utils/logger";
import { AgentPrompts } from "@/config/prompts/agent_prompts";

export const getManualContextDef = {
  type: "function" as const,
  function: {
    name: "get_manual_context",
    description: AgentPrompts.ManualContextIntent,
    parameters: {
      type: "object",
      properties: {
        query: { 
          type: "string",
          description: "The topic or query to look up in the business manual."
        }
      },
      required: ["query"]
    }
  }
};

export async function getManualContextTool(): Promise<string> {
  logger.info("Executing get_manual_context tool");
  try {
    const manualPath = path.join(process.cwd(), "data", "business_manual.md");
    if (fs.existsSync(manualPath)) {
      const content = fs.readFileSync(manualPath, "utf-8");
      return JSON.stringify({ data: content.substring(0, 5000) });
    }
  } catch (e) {
    logger.warn("Manual read failed", { error: String(e) });
  }
  return JSON.stringify({ data: "EMPTY_RESULT" });
}
