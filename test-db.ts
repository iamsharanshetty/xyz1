import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

// We need an absolute sure way to fetch all agents and their website embedded images
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

async function check() {
  const agentId = '6893d6cb-ffef-431d-8953-ff7e9ebdc4b6';
  const { data: agent, error: agentError } = await supabase.from('agents').select('settings').eq('id', agentId).single();
  if (agentError) { throw agentError; }
  
  const websiteUrl = agent?.settings?.url;
  console.log("Agent Website:", websiteUrl);

  const { data: embeddings, error: embError } = await supabase.from('website_embeddings').select('website_url, page_url, metadata').eq('website_url', websiteUrl);
  if (embError) { throw embError; }

  let imagePieces = 0;
  for (const emb of (embeddings || [])) {
    if (emb.metadata?.images) {
      if (Array.isArray(emb.metadata.images)) {
        imagePieces += emb.metadata.images.length;
        console.log(`URL: ${emb.page_url} -> ${emb.metadata.images.length} images`);
        if (emb.metadata.images.length > 0) {
            console.log("Sample image:", emb.metadata.images[0].src);
        }
      }
    }
  }
  console.log("Total unique images found across chunks for Exact Website URL:", imagePieces);

  // Wildcard check
  if (websiteUrl) {
    const domain = websiteUrl.replace('https://', '').replace('http://', '').replace('www.', '').split('/')[0];
    const { data: all_domains } = await supabase.from('website_embeddings').select('website_url, metadata').ilike('website_url', `%${domain}%`);
    let imageTotalDomain = 0;
    for (const e of (all_domains || [])) {
        if (e.metadata?.images && Array.isArray(e.metadata.images)) {
            imageTotalDomain += e.metadata.images.length;
        }
    }
    console.log("Total images for any domain matching", domain, ":", imageTotalDomain);
  }
}

check().catch(console.error);
