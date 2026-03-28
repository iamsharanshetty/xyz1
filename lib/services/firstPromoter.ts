import axios from "axios";

const API_ENDPOINT = "https://v2.firstpromoter.com/api/v2/track/signup";

/**
 * Tracks a signup event with FirstPromoter.
 * 
 * @param email The email of the user who signed up.
 * @param tid The tracking ID from the _fprom_tid cookie.
 */
export async function trackSignup(email: string, tid: string) {
    const apiKey = process.env.FIRSTPROMOTER_API_KEY;
    const accountId = process.env.FIRSTPROMOTER_ACCOUNT_ID;

    if (!apiKey || !accountId) {
        console.warn("[FirstPromoter] Missing API Key or Account ID. Skipping tracking.");
        return;
    }

    try {
        const response = await axios.post(
            API_ENDPOINT,
            { email, tid },
            {
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`,
                    "Account-ID": accountId,
                },
            }
        );

        return response.data;
    } catch (error: any) {
        console.error("[FirstPromoter] Signup tracking failed:", error?.response?.data || error.message);
        throw error;
    }
}
