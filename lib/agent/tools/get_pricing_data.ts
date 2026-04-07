import { logger } from "@/lib/utils/logger";
import { cleanHtmlToMarkdown } from "../data_cleaner";
import { AgentPrompts } from "@/config/prompts/agent_prompts";

export const getPricingDataDef = {
  type: "function" as const,
  function: {
    name: "get_pricing_data",
    description: AgentPrompts.PricingDataIntent,
    parameters: {
      type: "object",
      properties: {
        rawContent: {
          type: "string",
          description: "Raw HTML or text context to extract prices from."
        }
      },
      required: ["rawContent"]
    }
  }
};

export async function getPricingDataTool(args: { rawContent: string }): Promise<string> {
  logger.info("Executing get_pricing_data tool", { contentLength: args.rawContent?.length });
  
  if (!args.rawContent || args.rawContent.trim() === "") return JSON.stringify({ data: "EMPTY_RESULT" });
  
  const markdown = cleanHtmlToMarkdown(args.rawContent);
  
  // Specific logic to ensure high-accuracy retrieval for pricing
  const lines = markdown.split('\n');
  const cleanLines = lines.filter(line => {
    const l = line.toLowerCase();
    // Exclude links or promotional material mimicking prices
    return !l.includes("gift card") && !l.includes("promotion");
  });
  
  // We'll limit the length to pass back only the most relevant segment if it gets too large,
  // but to keep tables mostly intact we leave it large
  const result = cleanLines.join('\n').trim();
  
  // Technical logging
  logger.info("Extracted clean pricing data", { originalLength: markdown.length, newLength: result.length });
  
  if (!result || result.length < 5) return JSON.stringify({ data: "EMPTY_RESULT" });

  return JSON.stringify({ data: result.substring(0, 4000) });
}
