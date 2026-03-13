import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
    const { data, error } = await supabase
        .from('website_embeddings')
        .select('website_url, page_url, metadata')
        .not('metadata->images', 'is', null)
        .limit(10);

    if (error) {
        console.error('Error fetching data:', error);
        return;
    }

    console.log(`Found ${data?.length || 0} rows with images.`);

    if (data && data.length > 0) {
        for (const row of data) {
            if (row.metadata?.images) {
                console.log(`- ${row.page_url}: ${row.metadata.images.length} images`);
                console.log(`  Sample:`, row.metadata.images[0]);
            }
        }
    }
}

main();
