import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { trackSignup } from "@/lib/services/firstPromoter";

vi.mock("axios");

describe("FirstPromoter Service", () => {
    const email = "test@example.com";
    const tid = "test_tid_123";

    beforeEach(() => {
        vi.clearAllMocks();
        process.env.FIRSTPROMOTER_API_KEY = "dummy_key";
        process.env.FIRSTPROMOTER_ACCOUNT_ID = "dummy_id";
    });

    it("should call firstpromoter api with correct headers and data", async () => {
        const mockResponse = { data: { success: true } };
        (axios.post as any).mockResolvedValue(mockResponse);

        await trackSignup(email, tid);

        expect(axios.post).toHaveBeenCalledWith(
            "https://v2.firstpromoter.com/api/v2/track/signup",
            { email, tid },
            {
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer dummy_key",
                    "Account-ID": "dummy_id",
                },
            }
        );
    });

    it("should skip tracking if api key or account id is missing", async () => {
        delete process.env.FIRSTPROMOTER_API_KEY;
        
        await trackSignup(email, tid);

        expect(axios.post).not.toHaveBeenCalled();
    });

    it("should handle api errors gracefully", async () => {
        const errorMessage = "API error";
        (axios.post as any).mockRejectedValue(new Error(errorMessage));

        await expect(trackSignup(email, tid)).rejects.toThrow(errorMessage);
    });
});
