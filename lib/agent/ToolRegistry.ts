/**
 * ToolRegistry — Central registry for all agent tools.
 *
 * Tools are split into two types:
 *   - Context-aware tools: receive the pre-fetched page context automatically
 *     (get_service_list, get_pricing_data, get_booking_gateway)
 *   - Standalone tools: operate independently (get_manual_context)
 *
 * The AgentOrchestrator injects pageContext into context-aware tool executors
 * so the LLM never needs to pass raw HTML as an argument.
 */

import { getServiceListDef, getServiceListTool } from "./tools/get_service_list";
import { getPricingDataDef, getPricingDataTool } from "./tools/get_pricing_data";
import { getBookingGatewayDef, getBookingGatewayTool } from "./tools/get_booking_gateway";
import { getManualContextDef, getManualContextTool } from "./tools/get_manual_context";

export const ToolDefinitions = [
  getServiceListDef,
  getPricingDataDef,
  getBookingGatewayDef,
  getManualContextDef
];

// Tools that receive the injected page context as a second argument
const CONTEXT_AWARE_TOOLS = new Set([
  "get_service_list",
  "get_pricing_data",
  "get_booking_gateway",
]);

type ToolExecutorFn = (args: any, injectedContext?: string) => Promise<string>;

const _executors: Record<string, ToolExecutorFn> = {
  get_service_list: getServiceListTool,
  get_pricing_data: getPricingDataTool,
  get_booking_gateway: getBookingGatewayTool,
  get_manual_context: getManualContextTool,
};

/**
 * Build a set of tool executors that automatically inject page context
 * for context-aware tools.
 */
export function buildToolExecutors(
  pageContext: string
): Record<string, (args: any) => Promise<string>> {
  const executors: Record<string, (args: any) => Promise<string>> = {};

  for (const [name, fn] of Object.entries(_executors)) {
    if (CONTEXT_AWARE_TOOLS.has(name)) {
      // Bind the page context as the second argument
      executors[name] = (args: any) => fn(args, pageContext);
    } else {
      executors[name] = (args: any) => fn(args);
    }
  }

  return executors;
}

// Legacy export for backward-compat (no context injection)
export const ToolExecutors = _executors;
