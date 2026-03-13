import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
    const { data, error } = await supabase
        .from('website_embeddings')
        .select("page_url, metadata->>buttons")
        .ilike('page_url', '%irvinenailsirvine.com%')
        .not('metadata->buttons', 'is', 'null')
        .limit(10);

    if (error) {
        console.error('Error fetching buttons:', error);
        return;
    }

    console.log(`Found ${data.length} rows with buttons.`);
    data.forEach(row => {
        let buttons = [];
        try {
            buttons = JSON.parse(row.buttons);
        } catch (e) { }
        console.log(`\n- ${row.page_url}: ${buttons?.length} buttons`);
        const bookingButtons = buttons?.filter((b: any) => b.actionType === 'booking');
        console.log(`  Booking buttons: ${bookingButtons?.length}`);
        bookingButtons?.forEach((b: any) => console.log('    Button:', b));
    });
}

main().catch(console.error);
