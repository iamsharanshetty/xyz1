
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Manual env parsing since dotenv install is flaky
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
                if (key && !key.startsWith('#')) {
                    env[key] = value;
                }
            }
        });
        return env;
    } catch (e) {
        console.error('Failed to load .env.local', e);
        return {};
    }
}

const env = loadEnv();
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase credentials');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function enableRealtime() {
    console.log('Attempting to enable realtime via RPC...');

    try {
        console.log('Supabase JS client initialized. Checking connection...');
        const { data, error } = await supabase.from('website_embeddings').select('count', { count: 'exact', head: true });

        if (error) {
            console.error('Connection check failed:', error.message);
        } else {
            console.log('Connection successful. Row count:', data);
            console.log('NOTE: Cannot execute DDL (ALTER PUBLICATION) via supabase-js client without a helper RPC.');
            console.log('Please run the following SQL in the Supabase Dashboard SQL Editor:');
            console.log('alter publication supabase_realtime add table website_embeddings;');
        }
    } catch (err) {
        console.error('Script error:', err);
    }
}

enableRealtime();
