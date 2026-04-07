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

export const ToolExecutors: Record<string, (args: any) => Promise<string>> = {
  get_service_list: getServiceListTool,
  get_pricing_data: getPricingDataTool,
  get_booking_gateway: getBookingGatewayTool,
  get_manual_context: getManualContextTool
};
