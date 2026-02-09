
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);

// @ts-ignore
const pdfLib = require('pdf-parse');

import { createClient } from "@supabase/supabase-js";

// Load environment variables
dotenv.config({ path: '.env.local' });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Missing Supabase env vars");
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const PDF_PATH = 'C:\\Users\\User\\Documents\\Alenta_dumpers\\alen\\Alenta Website Content .pdf';
const WEBSITE_URL = 'https://alenta.ai';
const AGENT_NAME = 'Alenta Representative';

async function main() {
    console.log("🚀 Starting Alenta Agent Setup...");

    // 1. Read PDF
    if (!fs.existsSync(PDF_PATH)) {
        console.error(`❌ PDF not found at: ${PDF_PATH}`);
        process.exit(1);
    }

    console.log(`📖 Reading PDF from ${PDF_PATH}...`);
    const dataBuffer = fs.readFileSync(PDF_PATH);
    let content = "";

    try {
        // robust check
        if (typeof pdfLib === 'function') {
            const data = await pdfLib(dataBuffer);
            content = data.text;
        } else if (pdfLib.PDFParse) {
            const parser = new pdfLib.PDFParse({});
            const fileUrl = pathToFileURL(PDF_PATH).href;
            await parser.load({ data: dataBuffer, url: fileUrl });
            content = await parser.getText();
        } else {
            // Try assuming default export is the function if transpiled
            if (pdfLib.default && typeof pdfLib.default === 'function') {
                const data = await pdfLib.default(dataBuffer);
                content = data.text;
            } else {
                throw new Error(`Unknown pdf-parse export structure: ${Object.keys(pdfLib)}`);
            }
        }
        if (content) {
            // ✅ Clean extracted text
            content = content
                // Replace multiple newlines with double newline to preserve paragraph structure
                .replace(/\n\s*\n/g, '\n\n')
                // Replace excessive whitespace within lines
                .replace(/[ \t]+/g, ' ')
                // Remove page numbers often found in PDFs (simple heurstic)
                .replace(/^\s*\d+\s*$/gm, '')
                .trim();

            console.log("Cleaned content snippet:", content.substring(0, 100));
        }
    } catch (e) {
        console.error("❌ Error parsing PDF:", e);
        process.exit(1);
    }

    console.log(`✅ Extracted ${content.length} characters of text.`);

    // 2. Get User ID
    console.log("👤 Fetching a user ID to assign the agent to...");
    const { data: users, error: userError } = await supabase
        .from('profiles')
        .select('id, email')
        .limit(1);

    if (userError || !users || users.length === 0) {
        console.error("❌ Could not find any user in 'profiles' table. Pls ensure at least 1 user exists.", userError);
        process.exit(1);
    }

    const userId = users[0].id;
    console.log(`✅ Using User ID: ${userId} (${users[0].email})`);

    // 3. Create/Update Agent
    console.log(`🤖 Upserting Agent '${AGENT_NAME}'...`);

    const { data: existingAgents } = await supabase
        .from('agents')
        .select('id')
        .eq('website_url', WEBSITE_URL)
        .limit(1);

    let agentId;
    if (existingAgents && existingAgents.length > 0) {
        agentId = existingAgents[0].id;
        console.log(`   Found existing agent: ${agentId}`);
        await supabase.from('agents').update({
            name: AGENT_NAME,
            role: 'support',
            system_prompt: `You are the official Alenta AI representative. 
            You answer questions about Alenta's services, pricing, and features based on the provided website content.
            
            FORMATTING RULES:
            - Always use Markdown for formatting.
            - Use **bold** for key terms and service names.
            - Use bullet points for lists, and ENSURE there is a blank line between each item.
            - Use double newlines between paragraphs for better readability.
            - Be professional, helpful, and concise. always reply in markdown format.`,
            settings: { url: WEBSITE_URL, description: "Official Alenta Website Agent", tone: "Professional, Helpful" },
            updated_at: new Date().toISOString()
        }).eq('id', agentId);
        console.log(`   Updated agent settings.`);
    } else {
        const { data: newAgent, error: createError } = await supabase
            .from('agents')
            .insert({
                user_id: userId,
                name: AGENT_NAME,
                role: 'support',
                status: 'active',
                website_url: WEBSITE_URL,
                system_prompt: `You are the official Alenta AI representative. 
                You answer questions about Alenta's services, pricing, and features based on the provided website content.
                
                FORMATTING RULES:
                - Always use Markdown for formatting.
                - Use **bold** for key terms and service names.
                - Use bullet points for lists, and ENSURE there is a blank line between each item.
                - Use double newlines between paragraphs for better readability.
                - Be professional, helpful, and concise.`,
                settings: { url: WEBSITE_URL, description: "Official Alenta Website Agent", tone: "Professional, Helpful" },
            })
            .select()
            .single();

        if (createError) {
            console.error("❌ Error creating agent:", createError);
            process.exit(1);
        }
        agentId = newAgent.id;
        console.log(`   Created new agent: ${agentId}`);
    }

    // 4. Ingest Content
    console.log("🧠 Processing Embeddings...");
    // Dynamic import for Service
    const { EmbeddingService } = await import('../lib/services/embeddings');
    const embeddingService = new EmbeddingService();

    console.log("   Deleting old embeddings...");
    await embeddingService.deleteWebsiteEmbeddings(WEBSITE_URL, supabase);

    console.log("   Generating and storing new embeddings...");
    try {
        const stats = await embeddingService.storeEmbeddings(
            WEBSITE_URL,
            WEBSITE_URL,
            content,
            { source: 'pdf_upload', filename: 'Alenta Website Content.pdf' },
            supabase
        );
        console.log(`✅ Ingestion complete!`);
        console.log(`   Chunks saved: ${stats.chunksSaved}`);
    } catch (e) {
        console.error("❌ Error storing embeddings:", e);
    }

    console.log("\n🎉 Setup Complete!");
    console.log(`Agent ID: ${agentId}`);
}

main().catch(console.error);
