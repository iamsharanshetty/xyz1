import { logger } from "@/lib/utils/logger";
import { cleanHtmlToMarkdown } from "../data_cleaner";
import { AgentPrompts } from "@/config/prompts/agent_prompts";

export const getServiceListDef = {
  type: "function" as const,
  function: {
    name: "get_service_list",
    description: AgentPrompts.ServiceListIntent,
    parameters: {
      type: "object",
      properties: {},
      required: []
    }
  }
};

export async function getServiceListTool(
  _args: Record<string, unknown>,
  injectedContext?: string
): Promise<string> {
  logger.info("Tool:get_service_list executing", { hasContext: !!injectedContext });

  const content = injectedContext || "";

  if (!content || content.trim().length < 10) {
    logger.info("Tool:get_service_list no usable context available");
    return JSON.stringify({ data: "EMPTY_RESULT" });
  }

  // If the content looks like HTML, clean it to markdown first
  const processed = content.includes("<") ? cleanHtmlToMarkdown(content) : content;

  if (!processed || processed.trim().length <= 5) {
    return JSON.stringify({ data: "EMPTY_RESULT" });
  }

  // Extract service-relevant sections: look for lines that mention services, offerings, categories
  const lines = processed.split("\n");
  const serviceLines: string[] = [];
  let inServiceBlock = false;

  for (const line of lines) {
    const lower = line.toLowerCase();
    // Check if this is a service-related header
    if (lower.includes("service") || lower.includes("offering") || lower.includes("treatment") ||
        lower.includes("manicure") || lower.includes("pedicure") || lower.includes("nail") ||
        lower.includes("design") || lower.includes("extension") || lower.includes("package")) {
      inServiceBlock = true;
    }
    if (inServiceBlock || line.startsWith("#") || line.startsWith("-") || line.startsWith("|")) {
      serviceLines.push(line);
    }
    // Reset block on empty lines after collecting some data
    if (line.trim() === "" && serviceLines.length > 3) {
      inServiceBlock = false;
    }
  }

  const result = serviceLines.length > 0 ? serviceLines.join("\n").trim() : processed.trim();
  logger.info("Tool:get_service_list extracted", { lines: serviceLines.length, resultLength: result.length });

  return JSON.stringify({ data: result.substring(0, 6000) });
}
