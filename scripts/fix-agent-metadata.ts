import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import { fetchWebsiteBranding } from "../lib/services/branding.js";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error("Missing Supabase credentials in .env.local");
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function fixAgentMetadata() {
    console.log("🔍 Fetching agents requiring metadata updates...");

    const { data: agents, error } = await supabase
        .from("agents")
        .select("id, name, website_url, settings");

    if (error) {
        console.error("Error fetching agents:", error);
        return;
    }

    console.log(`Found ${agents.length} agents. Checking metadata...`);

    for (const agent of agents) {
        const settings = agent.settings || {};

        // Check if summary/logo is missing
        const needsDescription = !settings.summary && !settings.description;
        const needsLogo = !settings.logoUrl;

        if ((needsDescription || needsLogo) && agent.website_url) {
            console.log(`\n📦 Processing: ${agent.name} (${agent.website_url})`);

            try {
                const branding = await fetchWebsiteBranding(agent.website_url);

                const updatedSettings = {
                    ...settings,
                    summary: settings.summary || branding.description || settings.description,
                    logoUrl: settings.logoUrl || branding.logoUrl,
                    primaryColor: settings.primaryColor || branding.primaryColor,
                    secondaryColor: settings.secondaryColor || branding.secondaryColor,
                };

                const { error: updateError } = await supabase
                    .from("agents")
                    .update({ settings: updatedSettings })
                    .eq("id", agent.id);

                if (updateError) {
                    console.error(`❌ Failed to update ${agent.name}:`, updateError.message);
                } else {
                    console.log(`✅ Updated ${agent.name}:`);
                    if (branding.description) console.log(`   - Description: ${branding.description.substring(0, 50)}...`);
                    if (branding.logoUrl) console.log(`   - Logo: ${branding.logoUrl}`);
                }
            } catch (e) {
                console.error(`❌ Error fetching ${agent.website_url}:`, e);
            }
        } else {
            console.log(`⏭️ Skipping ${agent.name} (already has metadata or no URL)`);
        }
    }

    console.log("\n✨ Metadata fix complete!");
}

fixAgentMetadata();
