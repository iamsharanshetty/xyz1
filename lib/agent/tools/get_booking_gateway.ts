import { logger } from "@/lib/utils/logger";
import { AgentPrompts } from "@/config/prompts/agent_prompts";

export const getBookingGatewayDef = {
  type: "function" as const,
  function: {
    name: "get_booking_gateway",
    description: AgentPrompts.BookingGatewayIntent,
    parameters: {
      type: "object",
      properties: {
        intentConfirmed: {
          type: "boolean",
          description: "Whether the user's booking intent is genuinely confirmed."
        }
      },
      required: ["intentConfirmed"]
    }
  }
};

export async function getBookingGatewayTool(args: { intentConfirmed: boolean }): Promise<string> {
  logger.info("Executing get_booking_gateway tool", { intentConfirmed: args.intentConfirmed });
  
  if (!args.intentConfirmed) {
    return JSON.stringify({ data: "Intent not yet confirmed. Ask user for more details." });
  }
  
  // Real implementation would look up the specific gateway link based on the agent or website ID
  return JSON.stringify({ data: "https://booking-gateway-placeholder.link" });
}
