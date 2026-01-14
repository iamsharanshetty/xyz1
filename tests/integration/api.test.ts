// tests/integration/api.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CRMService } from "@/lib/services/crmService";
import { AIAgentService } from "@/lib/services/aiAgent";

// Mock environment variables
const originalEnv = process.env;

// Mock dependencies
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(),
}));

vi.mock("@/lib/openai", () => ({
  openai: {},
}));

// Mock config to bypass security check
vi.mock("@/lib/config.server", () => ({
  config: {
    openai: { apiKey: "test-key" },
    supabase: { url: "https://test.supabase.co", serviceKey: "test-key" }
  }
}));

// Mock LangChainService to avoid transitive dependencies
vi.mock("@/lib/services/langchainService", () => {
  return {
    LangChainService: vi.fn().mockImplementation(() => ({
      generateResponse: vi.fn().mockResolvedValue("Test response"),
    })),
  };
});

describe("Integration Logic Verification", () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    // Reset fetch mock
    global.fetch = vi.fn();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.clearAllMocks();
  });

  describe("CRMService (HubSpot)", () => {
    it("should skip sync if API key is missing", async () => {
      delete process.env.HUBSPOT_API_KEY;
      const crmService = new CRMService();
      const result = await crmService.syncToHubSpot(
        {
          email: "test@example.com",
          name: "Test",
          phone: "123",
          company: "Test Co",
          interest: "Test",
          capturedAt: new Date().toISOString(),
          conversationId: "test-id"
        },
        "Test Agent"
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("not configured");
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("should send correct payload to HubSpot when configured", async () => {
      process.env.HUBSPOT_API_KEY = "fake-key";
      const crmService = new CRMService();

      // Mock successful HubSpot response
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ id: "12345" }),
      });

      const leadData = {
        name: "John Doe",
        email: "john@example.com",
        phone: "1234567890",
        interest: "Buying a house",
        conversationId: "conv-123",
        capturedAt: new Date().toISOString()
      };

      const result = await crmService.syncToHubSpot(leadData, "Real Estate Agent");

      expect(result.success).toBe(true);
      expect(result.crmContactId).toBe("12345");

      // Verify API call
      expect(global.fetch).toHaveBeenCalledWith(
        "https://api.hubapi.com/crm/v3/objects/contacts",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer fake-key"
          }),
          body: expect.stringContaining("John")
        })
      );
    });
  });

  describe("Webhook Logic", () => {
    it("should send correct JSON payload to webhook URL", async () => {
      const agentService = new AIAgentService();
      const webhookUrl = "https://example.com/webhook";

      // Mock successful webhook response
      (global.fetch as any).mockResolvedValue({
        ok: true,
      });

      const leadData = {
        name: "Jane Smith",
        email: "jane@example.com",
        phone: "555-0123",
        company: "Jane Co",
        interest: "Webhook interest",
        capturedAt: new Date().toISOString(),
        conversationId: "webhook-conv-id"
      };

      const success = await agentService.sendLeadToWebhook(webhookUrl, leadData);

      expect(success).toBe(true);

      // Verify fetch call
      expect(global.fetch).toHaveBeenCalledWith(
        webhookUrl,
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json"
          }),
          body: expect.stringContaining("lead_captured")
        })
      );

      // Verify payload structure in detail
      const call = (global.fetch as any).mock.calls[0];
      const body = JSON.parse(call[1].body);
      expect(body.event).toBe("lead_captured");
      expect(body.lead.email).toBe("jane@example.com");
    });

    it("should handle failed webhook requests", async () => {
      const agentService = new AIAgentService();

      // Mock failed response
      (global.fetch as any).mockResolvedValue({
        ok: false,
        status: 500
      });

      const success = await agentService.sendLeadToWebhook("https://bad.url", {
        name: "Fail Test",
        email: "fail@test.com",
        phone: "123",
        company: "Fail Co",
        interest: "Fail",
        capturedAt: new Date().toISOString(),
        conversationId: "fail-id"
      });
      expect(success).toBe(false);
    });
  });
});
