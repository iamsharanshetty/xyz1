
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Use SERVICE ROLE KEY to bypass RLS
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Service Role Key');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugServiceRole() {
    console.log('--- Attempting Service Role Insert (Bypasses RLS) ---');

    const orgName = `Service Role Org ${Date.now()}`;
    const { data: org, error: orgError } = await supabase
        .from('organizations')
        .insert({ name: orgName })
        .select()
        .single();

    if (orgError) {
        console.error('Service Role Insert Failed:', orgError);
        console.log('NOTE: If this fails, it is likely a TRIGGER or CONSTRAINT, not RLS.');
    } else {
        console.log('Service Role Insert SUCCEEDED:', org.id);
        console.log('Conclusion: The issue IS with RLS policies for the authenticated user.');

        // Cleanup
        await supabase.from('organizations').delete().eq('id', org.id);
    }
}

debugServiceRole();
