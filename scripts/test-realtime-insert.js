
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

function loadEnv() {
    try {
        const envPath = path.resolve('.env.local');
        if (!fs.existsSync(envPath)) return {};
        const content = fs.readFileSync(envPath, 'utf8');
        const env = {};
        content.split('\n').forEach(line => {
            const parts = line.split('=');
            if (parts.length >= 2) {
                const key = parts[0].trim();
                const value = parts.slice(1).join('=').trim();
                if (key && !key.startsWith('#')) env[key] = value;
            }
        });
        return env;
    } catch (e) { return {}; }
}

const env = loadEnv();
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing credentials');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function insertTestEmbedding() {
    const targetUrl = 'https://nagarjun-h.vercel.app/';
    console.log(`Inserting test record for ${targetUrl}...`);

    // Create a dummy embedding vector (1536 dimensions)
    const dummyEmbedding = Array(1536).fill(0.1);

    const { data, error } = await supabase
        .from('website_embeddings')
        .insert([
            {
                website_url: targetUrl,
                page_url: `${targetUrl}/test-realtime-${Date.now()}`,
                content_section: 'Test content for realtime debugging',
                embedding: dummyEmbedding,
                metadata: { title: 'Realtime Test Page' }
            }
        ])
        .select();

    if (error) {
        console.error('Insert failed:', error);
    } else {
        console.log('Insert successful:', data);
        console.log('Check your dashboard debug component NOW!');
    }
}

insertTestEmbedding();
