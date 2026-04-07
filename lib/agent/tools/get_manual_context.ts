import * as fs from "fs";
import * as path from "path";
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

export async function getManualContextTool(
  _args?: Record<string, unknown>
): Promise<string> {
  logger.info("Tool:get_manual_context executing");
  try {
    const manualPath = path.join(process.cwd(), "data", "business_manual.md");
    if (fs.existsSync(manualPath)) {
      const content = fs.readFileSync(manualPath, "utf-8");
      if (content.trim().length > 0) {
        logger.info("Tool:get_manual_context loaded manual", { length: content.length });
        return JSON.stringify({ data: content.substring(0, 5000) });
      }
    }
    logger.info("Tool:get_manual_context manual file not found or empty");
  } catch (e) {
    logger.warn("Tool:get_manual_context read failed", { error: String(e) });
  }
  return JSON.stringify({ data: "EMPTY_RESULT" });
}
