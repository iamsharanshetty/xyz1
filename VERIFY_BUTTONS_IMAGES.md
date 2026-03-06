# How to Verify Buttons & Images Are Being Scraped

This guide provides multiple methods to verify that buttons and images are being extracted and stored correctly.

## Method 1: Database Query (Direct Check)

Query the `website_embeddings` table to see if buttons/images are stored in metadata:

```sql
-- Check if any buttons/images exist for a website
SELECT 
  website_url,
  page_url,
  metadata->'buttons' as buttons,
  metadata->'images' as images,
  created_at
FROM website_embeddings
WHERE website_url = 'https://your-website.com'
  AND metadata->'buttons' IS NOT NULL
  OR metadata->'images' IS NOT NULL
ORDER BY created_at DESC
LIMIT 10;
```

```sql
-- Count buttons and images per website
SELECT 
  website_url,
  COUNT(*) FILTER (WHERE metadata->'buttons' IS NOT NULL) as pages_with_buttons,
  COUNT(*) FILTER (WHERE metadata->'images' IS NOT NULL) as pages_with_images,
  jsonb_array_length(COALESCE(metadata->'buttons', '[]'::jsonb)) as total_buttons,
  jsonb_array_length(COALESCE(metadata->'images', '[]'::jsonb)) as total_images
FROM website_embeddings
WHERE website_url = 'https://your-website.com'
GROUP BY website_url;
```

## Method 2: API Endpoint Test

Use the `/api/v2/chat/actions` endpoint to retrieve buttons/images:

```bash
# Test the API endpoint
curl -X POST http://localhost:3000/api/v2/chat/actions \
  -H "Content-Type: application/json" \
  -d '{
    "websiteUrl": "https://your-website.com",
    "query": "book appointment"
  }'
```

Expected response:
```json
{
  "buttons": [
    {
      "text": "Book Now",
      "href": "/booking",
      "actionType": "booking"
    }
  ],
  "images": [
    {
      "src": "https://your-website.com/image.jpg",
      "alt": "Product image",
      "type": "product"
    }
  ]
}
```

## Method 3: Check During Scraping (Logs)

When scraping a website, check the logs for button/image extraction:

1. **Start scraping** via the dashboard or API
2. **Watch the logs** for messages like:
   - `"Extracted X buttons"`
   - `"Extracted Y images"`
   - `"Storing embeddings with buttons/images"`

Example log output:
```
[INFO] Scraping page: https://your-website.com/booking
[INFO] Extracted 3 buttons: Book Now, Contact Us, View Pricing
[INFO] Extracted 5 images: product-1.jpg, hero-image.png, ...
[INFO] Storing embeddings with 3 buttons and 5 images
```

## Method 4: Browser DevTools (Network Tab)

1. Open the agent preview page or chat widget
2. Open browser DevTools (F12)
3. Go to Network tab
4. Send a message in the chat
5. Look for the `/api/v2/chat/actions` request
6. Check the response to see if buttons/images are returned

## Method 5: Create a Test Script

Create a simple Node.js script to test:

```typescript
// test-buttons-images.ts
import { EmbeddingService } from './lib/services/embeddings';
import { createServiceClient } from './lib/supabase/service';

async function testButtonsImages() {
  const websiteUrl = 'https://your-website.com';
  const embeddingService = new EmbeddingService();
  const supabase = createServiceClient();

  console.log(`\n🔍 Checking buttons/images for: ${websiteUrl}\n`);

  // Get buttons
  const buttons = await embeddingService.getPageButtons(websiteUrl, undefined, supabase);
  console.log(`✅ Found ${buttons.length} buttons:`);
  buttons.forEach((btn, i) => {
    console.log(`  ${i + 1}. ${btn.text} (${btn.actionType}) - ${btn.href}`);
  });

  // Get images
  const images = await embeddingService.getPageImages(websiteUrl, undefined, supabase);
  console.log(`\n✅ Found ${images.length} images:`);
  images.forEach((img, i) => {
    console.log(`  ${i + 1}. ${img.alt || 'No alt'} (${img.type}) - ${img.src}`);
  });

  if (buttons.length === 0 && images.length === 0) {
    console.log('\n⚠️  No buttons or images found. Make sure:');
    console.log('  1. The website has been scraped');
    console.log('  2. The scraper extracted buttons/images');
    console.log('  3. The metadata was stored correctly');
  }
}

testButtonsImages().catch(console.error);
```

## Method 6: Check Scraper Output

Verify the scraper is extracting buttons/images by checking the scraper service:

```typescript
// Check what the scraper returns
import { WebScraper } from './lib/services/scraper';

const scraper = new WebScraper();
const result = await scraper.scrape('https://your-website.com');

console.log('Buttons:', result.buttons);
console.log('Images:', result.images);
```

## Method 7: Supabase Dashboard

1. Go to your Supabase dashboard
2. Navigate to **Table Editor** → `website_embeddings`
3. Filter by `website_url`
4. Click on a row to see the `metadata` column
5. Check if `buttons` and `images` arrays exist in the JSON

## Common Issues & Solutions

### Issue: No buttons/images found
**Possible causes:**
1. Website hasn't been scraped yet
2. Website doesn't have buttons/images
3. Scraper failed to extract them
4. Metadata wasn't stored correctly

**Solution:**
- Re-scrape the website
- Check scraper logs for errors
- Verify the website has interactive buttons/images

### Issue: Buttons/images exist but not showing in chat
**Possible causes:**
1. API endpoint not being called
2. Frontend not rendering them
3. Query doesn't match any buttons/images

**Solution:**
- Check browser console for errors
- Verify `/api/v2/chat/actions` is being called
- Check the response in Network tab

### Issue: Buttons/images stored but wrong format
**Check:**
- Metadata structure matches expected format
- Buttons have: `text`, `href`, `actionType`
- Images have: `src`, `alt`, `type`

## Quick Verification Checklist

- [ ] Website has been scraped successfully
- [ ] Database contains entries with `metadata->'buttons'` or `metadata->'images'`
- [ ] `/api/v2/chat/actions` returns buttons/images
- [ ] Scraper logs show extraction messages
- [ ] Chat UI displays buttons/images when available
- [ ] No errors in browser console or server logs

## Debugging Commands

```bash
# Check if embeddings exist for a website
psql -d your_database -c "
  SELECT COUNT(*) 
  FROM website_embeddings 
  WHERE website_url = 'https://your-website.com';
"

# Check metadata structure
psql -d your_database -c "
  SELECT 
    id,
    page_url,
    jsonb_pretty(metadata) as metadata
  FROM website_embeddings
  WHERE website_url = 'https://your-website.com'
  LIMIT 1;
"
```
