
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

async function checkRecentEmbeddings() {
    console.log('Checking recent embeddings...');
    // Fetch last 10 created embeddings
    const { data, error } = await supabase
        .from('website_embeddings')
        .select('website_url, page_url, created_at')
        .order('created_at', { ascending: false })
        .limit(10);

    if (error) {
        console.error('Error fetching embeddings:', error);
    } else {
        console.log('Recent embeddings:', JSON.stringify(data, null, 2));

        // Check specific URL
        const targetUrl = 'https://nagarjun-h.vercel.app/'; // The one from the screenshot
        const { count } = await supabase
            .from('website_embeddings')
            .select('*', { count: 'exact', head: true })
            .eq('website_url', targetUrl);

        console.log(`Count for exact match '${targetUrl}':`, count);

        // Check without trailing slash just in case
        const targetUrlNoSlash = 'https://nagarjun-h.vercel.app';
        const { count: countNoSlash } = await supabase
            .from('website_embeddings')
            .select('*', { count: 'exact', head: true })
            .eq('website_url', targetUrlNoSlash);

        console.log(`Count for exact match '${targetUrlNoSlash}':`, countNoSlash);
    }
}

checkRecentEmbeddings();
