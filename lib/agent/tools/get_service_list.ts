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
      properties: {
        rawContent: {
          type: "string",
          description: "Raw HTML or text to extract services from."
        }
      },
      required: ["rawContent"]
    }
  }
};

export async function getServiceListTool(args: { rawContent: string }): Promise<string> {
  logger.info("Executing get_service_list tool");
  
  if (!args.rawContent || args.rawContent.trim() === "") return JSON.stringify({ data: "EMPTY_RESULT" });
  
  const markdown = cleanHtmlToMarkdown(args.rawContent);
  if (!markdown || markdown.trim().length <= 5) {
     return JSON.stringify({ data: "EMPTY_RESULT" });
  }

  return JSON.stringify({ data: markdown.substring(0, 4000) });
}
