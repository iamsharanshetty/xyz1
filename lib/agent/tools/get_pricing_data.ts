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
      properties: {},
      required: []
    }
  }
};

// Noise patterns that pollute pricing results
const NOISE_PATTERNS = [
  /gift\s*card/i,
  /promotion/i,
  /promo\s*code/i,
  /coupon/i,
  /limited\s*time/i,
  /special\s*offer/i,
  /free\s*consultation/i,
];

// Patterns that indicate genuine pricing content
const PRICE_SIGNALS = [
  /\$\d+/,
  /\d+\.\d{2}/,
  /price/i,
  /cost/i,
  /rate/i,
  /starting\s*(at|from)/i,
  /per\s*(session|hour|visit)/i,
  /\bfrom\s*\$/i,
];

export async function getPricingDataTool(
  _args: Record<string, unknown>,
  injectedContext?: string
): Promise<string> {
  logger.info("Tool:get_pricing_data executing", { hasContext: !!injectedContext });

  const content = injectedContext || "";

  if (!content || content.trim().length < 10) {
    logger.info("Tool:get_pricing_data no usable context available");
    return JSON.stringify({ data: "EMPTY_RESULT" });
  }

  // If the content looks like HTML, clean it to markdown first
  const processed = content.includes("<") ? cleanHtmlToMarkdown(content) : content;

  if (!processed || processed.trim().length <= 5) {
    return JSON.stringify({ data: "EMPTY_RESULT" });
  }

  const lines = processed.split("\n");

  // Step 1: Filter out noise lines (gift cards, promotions)
  const cleanLines = lines.filter(line => {
    return !NOISE_PATTERNS.some(pattern => pattern.test(line));
  });

  // Step 2: Prioritize lines that contain actual pricing signals
  const pricingLines: string[] = [];
  let inPricingBlock = false;

  for (const line of cleanLines) {
    const hasPriceSignal = PRICE_SIGNALS.some(p => p.test(line));
    const isTableRow = line.trimStart().startsWith("|");
    const isHeader = line.trimStart().startsWith("#");

    if (hasPriceSignal || isTableRow) {
      inPricingBlock = true;
    }

    if (inPricingBlock || isHeader) {
      pricingLines.push(line);
    }

    // Stop pricing block on double empty line
    if (line.trim() === "" && pricingLines.length > 3) {
      inPricingBlock = false;
    }
  }

  // If we found pricing-specific lines, use them; otherwise fall back to full cleaned content
  const result = pricingLines.length > 2 ? pricingLines.join("\n").trim() : cleanLines.join("\n").trim();

  logger.info("Tool:get_pricing_data extracted", {
    originalLines: lines.length,
    pricingLines: pricingLines.length,
    resultLength: result.length
  });

  if (!result || result.length < 5) {
    return JSON.stringify({ data: "EMPTY_RESULT" });
  }

  return JSON.stringify({ data: result.substring(0, 6000) });
}
