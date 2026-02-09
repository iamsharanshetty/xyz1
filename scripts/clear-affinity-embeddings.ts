import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Missing environment variables');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
    const websiteUrl = 'https://affinitydentalcenter.com/';
    console.log(`Deleting embeddings for ${websiteUrl}...`);

    const { data, error, count } = await supabase
        .from('website_embeddings')
        .delete({ count: 'exact' })
        .eq('website_url', websiteUrl);

    if (error) {
        console.error('Error deleting embeddings:', error);
        return;
    }

    console.log(`Successfully deleted ${count} embeddings for ${websiteUrl}.`);
}

main();
