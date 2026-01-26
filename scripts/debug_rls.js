
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Using ANON KEY to simulate the browser/client-side restriction
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase credentials');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugRLS() {
    // 1. Sign in as the test user
    const { data: { session }, error: loginError } = await supabase.auth.signInWithPassword({
        email: 'testuser@example.com',
        password: 'password123',
    });

    if (loginError) {
        console.error('Login failed:', loginError);
        return;
    }

    console.log('Logged in as:', session.user.id);

    // 2. Try to Create Organization
    console.log('\n--- Attempting Organization Insert ---');
    const orgName = `Debug Org ${Date.now()}`;
    const { data: org, error: orgError } = await supabase
        .from('organizations')
        .insert({ name: orgName })
        .select()
        .single();

    if (orgError) {
        console.error('Organization Insert Failed:', orgError);
        // Try to get more info if possible (unlikely with just error object)
    } else {
        console.log('Organization Created:', org.id);

        // 3. Try to Add Member (if org creation succeeded)
        console.log('\n--- Attempting Member Insert ---');
        const { data: member, error: memberError } = await supabase
            .from('organization_members')
            .insert({
                organization_id: org.id,
                user_id: session.user.id,
                role: 'owner'
            })
            .select();

        if (memberError) {
            console.error('Member Insert Failed:', memberError);
        } else {
            console.log('Member Added:', member);
        }
    }

    // 4. Check existing memberships
    const { data: memberships, error: listError } = await supabase
        .from('organization_members')
        .select('*');

    console.log('\n--- Existing Memberships ---');
    if (listError) console.error(listError);
    else console.log(memberships);

}

debugRLS();
