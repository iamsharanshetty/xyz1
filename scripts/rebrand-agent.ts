import { createClient } from "@supabase/supabase-js";
import { fetchWebsiteBranding } from "../lib/services/branding";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function rebrandAgent(agentId: string) {
    console.log(`🔍 Fetching agent: ${agentId}`);

    // Disable SSL verification for the fetch (often needed for niche local business sites)
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

    const { data: agent, error } = await supabase
        .from("agents")
        .select("*")
        .eq("id", agentId)
        .single();

    if (error || !agent) {
        console.error("❌ Agent not found:", error);
        return;
    }

    const websiteUrl = agent.website_url || (agent.settings as any)?.url;
    if (!websiteUrl) {
        console.error("❌ Agent has no website URL");
        return;
    }

    console.log(`🌐 Scraping branding for: ${websiteUrl}`);
    const branding = await fetchWebsiteBranding(websiteUrl);
    console.log("✨ Extracted Branding:", JSON.stringify(branding, null, 2));

    const settings = agent.settings || {};
    const updatedSettings = {
        ...settings,
        summary: branding.description || settings.summary,
        logoUrl: branding.logoUrl || settings.logoUrl,
        primaryColor: branding.primaryColor || settings.primaryColor,
        secondaryColor: branding.secondaryColor || settings.secondaryColor,
        backgroundColor: branding.backgroundColor || settings.backgroundColor,
        fontFamily: branding.fontFamily || settings.fontFamily,
    };

    const { error: updateError } = await supabase
        .from("agents")
        .update({ settings: updatedSettings })
        .eq("id", agentId);

    if (updateError) {
        console.error("❌ Failed to update agent settings:", updateError);
    } else {
        console.log("✅ Agent branding updated successfully!");
    }
}

const targetAgentId = process.argv[2];
if (!targetAgentId) {
    console.error("Please provide an Agent ID: npx tsx scripts/rebrand-agent.ts <AGENT_ID>");
} else {
    rebrandAgent(targetAgentId).catch(console.error);
}
