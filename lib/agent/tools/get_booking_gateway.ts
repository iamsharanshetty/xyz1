import { logger } from "@/lib/utils/logger";
import { AgentPrompts } from "@/config/prompts/agent_prompts";

export const getBookingGatewayDef = {
  type: "function" as const,
  function: {
    name: "get_booking_gateway",
    description: AgentPrompts.BookingGatewayIntent,
    parameters: {
      type: "object",
      properties: {},
      required: []
    }
  }
};

export async function getBookingGatewayTool(
  _args: Record<string, unknown>,
  injectedContext?: string
): Promise<string> {
  logger.info("Tool:get_booking_gateway executing");

  // Try to extract booking URLs from the page context
  if (injectedContext) {
    const bookingPatterns = [
      /https?:\/\/[^\s"'<>]*book[^\s"'<>]*/gi,
      /https?:\/\/[^\s"'<>]*appointment[^\s"'<>]*/gi,
      /https?:\/\/[^\s"'<>]*schedule[^\s"'<>]*/gi,
      /https?:\/\/[^\s"'<>]*calendly[^\s"'<>]*/gi,
      /https?:\/\/[^\s"'<>]*acuity[^\s"'<>]*/gi,
    ];

    const foundUrls: string[] = [];
    for (const pattern of bookingPatterns) {
      const matches = injectedContext.match(pattern);
      if (matches) {
        foundUrls.push(...matches);
      }
    }

    // Deduplicate and filter out gift card / promo links
    const cleanUrls = [...new Set(foundUrls)].filter(url => {
      const lower = url.toLowerCase();
      return !lower.includes("gift") && !lower.includes("promo");
    });

    if (cleanUrls.length > 0) {
      logger.info("Tool:get_booking_gateway found booking URLs", { count: cleanUrls.length });
      return JSON.stringify({ data: cleanUrls[0], allLinks: cleanUrls });
    }
  }

  logger.info("Tool:get_booking_gateway no booking link found in context");
  return JSON.stringify({ data: "EMPTY_RESULT" });
}
