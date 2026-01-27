
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) { process.exit(1); }

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugRpc() {
    console.log('--- Attempting RPC Call ---');

    // SignUp a new user for this test to ensure we have a valid account on this project
    const email = `testrpc${Date.now()}@gmail.com`;
    const { data: { session }, error: loginError } = await supabase.auth.signUp({
        email,
        password: 'password123',
    });

    if (loginError) {
        console.error('SignUp Error:', loginError);
        return;
    }

    const orgName = `RPC Org ${Date.now()}`;
    console.log(`Calling create_organization_v2 with org_name: ${orgName}`);

    const { data, error } = await supabase
        .rpc('create_organization_v2', { org_name: orgName });

    if (error) {
        console.error('RPC FAILED:', JSON.stringify(error, null, 2));
        console.error('Full Error Object:', error);
    } else {
        console.log('RPC SUCCEEDED. Data:', data);
    }
}

debugRpc();
