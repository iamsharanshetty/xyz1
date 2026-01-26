
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) { process.exit(1); }

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugInsertNoSelect() {
    console.log('--- Attempting Insert WITHOUT Select ---');

    const orgName = `Blind Insert ${Date.now()}`;

    // NOTE: We do NOT chain .select() here.
    const { data, error, status, count } = await supabase
        .from('organizations')
        .insert({ name: orgName });

    if (error) {
        console.error('Insert FAILED:', error);
    } else {
        console.log('Insert SUCCEEDED (Status:', status, ')');
        console.log('This confirms the Issue is with RETURNING/SELECT permissions!');
    }
}

debugInsertNoSelect();
