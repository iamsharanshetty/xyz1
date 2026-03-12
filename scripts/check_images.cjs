const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error("Missing Supabase credentials");
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
    const { data, error } = await supabase
        .from('website_embeddings')
        .select('website_url, metadata')
        // We get elements for plbeautyhouse
        .ilike('website_url', '%plbeautyhouse%')
        .not('metadata->images', 'is', null)
        .limit(5);

    if (error) {
        console.error("Error:", error);
        return;
    }

    console.log("Found rows:", data?.length);
    if (data && data.length > 0) {
        for (const row of data) {
            console.log(`URL: ${row.website_url}`);
            const images = row.metadata?.images || [];
            console.log(`Images count: ${images.length}`);
            if (images.length > 0) {
                console.log(JSON.stringify(images.slice(0, 5), null, 2));
            }
        }
    }
}

check();
