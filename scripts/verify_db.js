
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase URL or Key in .env');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
    console.log('Checking connection to:', supabaseUrl);

    // Try to select from profiles
    const { data, error } = await supabase.from('profiles').select('count', { count: 'exact', head: true });

    if (error) {
        console.error('Error connecting/fetching:', error);
        if (error.code === '42P01') {
            console.log('Result: Database is connected but tables are missing (relation does not exist).');
        } else {
            console.log('Result: Database access error.');
        }
    } else {
        console.log('Result: Database is connected and profiles table exists.');
    }

    // Check organizations
    const { error: orgError } = await supabase.from('organizations').select('count', { count: 'exact', head: true });
    if (orgError) {
        console.error('Organization table check failed:', orgError.message);
    } else {
        console.log('Organization table exists.');
    }
}

check();
