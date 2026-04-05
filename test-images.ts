import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function checkImages() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const { data, error } = await supabase
    .from('website_embeddings')
    .select('metadata, content, page_url')
    .ilike('website_url', '%tomjames.com%');

  if (error) {
    console.error(error);
    return;
  }

  const allImages = new Map();
  for (const row of data) {
    if (row.metadata?.images) {
      for (const img of row.metadata.images) {
        if (!allImages.has(img.src)) {
            allImages.set(img.src, img);
        }
      }
    }
  }

  console.log(`Total unique images: ${allImages.size}`);
  Array.from(allImages.values()).forEach((img, i) => {
    console.log(`\nImage ${i+1}:`);
    console.log(`SRC: ${img.src}`);
    console.log(`ALT: ${img.alt || 'null'}`);
    console.log(`TYPE: ${img.type}`);
    console.log(`DIMS: w=${img.dimensions?.width} h=${img.dimensions?.height}`);
  });
}

checkImages().catch(console.error);
