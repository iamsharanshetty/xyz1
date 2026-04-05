import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function trigger() {
  const { ingestWebsiteHandler } = await import('./jobs/ingest-website.js');
  const url = 'https://www.tomjames.com';
  const agentId = '6893d6cb-ffef-431d-8953-ff7e9ebdc4b6';
  const userId = '1b2caade-2e38-4a6c-9402-dd1ea1aff2dd'; // Just needs an id or undefined

  // Force puppeteer scraper with maxPages: 2 just to get the homepage images quickly
  console.log("Triggering ingestWebsiteHandler...");
  const result = await ingestWebsiteHandler({
    url,
    agentId,
    useBrowser: true, // Force full browser for lazy loaded images
    maxPages: 3,
    forceRefresh: true
  });
  console.log("Ingest completed:", result);
}
trigger().catch(console.error);
