# Button & Image Extraction Feature - Implementation Guide

## Overview
This feature enables the AI agent to extract and display interactive buttons (booking, contact, purchase, etc.) and images from scraped websites, showing them directly in the chat interface.

## What Was Implemented

### 1. Core Services
- **ActionExtractor** (`lib/services/actionExtractor.ts`): Extracts buttons from HTML and Puppeteer pages
- **ImageExtractor** (`lib/services/imageExtractor.ts`): Extracts images from HTML and Puppeteer pages
- Both services classify and filter buttons/images intelligently

### 2. Scraper Integration
- **WebScraper** and **BrowserScraper** now extract buttons/images during scraping
- Buttons/images are stored in the `ScrapedPage` and `BrowserScrapedPage` interfaces
- Browser scraper loads images in a second pass to optimize performance

### 3. Storage & Retrieval
- Buttons/images stored in `website_embeddings.metadata` JSONB field
- New retrieval functions:
  - `getPageButtons(websiteUrl, pageUrl?)`
  - `getPageImages(websiteUrl, pageUrl?)`
  - `getButtonsByActionType(websiteUrl, actionType)`

### 4. UI Components
- **ActionButton** (`components/chat/ActionButton.tsx`): Renders interactive buttons with icons
- **MessageImage** (`components/chat/MessageImage.tsx`): Displays images with error handling
- **ChatWidget** updated to render buttons/images

### 5. AI Integration
- AI agent retrieves relevant buttons/images based on user queries
- System prompt updated to reference available actions
- Chat API includes buttons/images in responses

## How It Works

### Extraction Flow
1. **During Scraping**: 
   - Buttons extracted from `<button>`, `<a>` styled as buttons, form submits
   - Images extracted from `<img>`, `<picture>`, and background images
   - Both are classified by type (booking, contact, product, etc.)

2. **During Storage**:
   - Buttons/images stored in first chunk's metadata
   - Associated with `website_url` and `page_url`

3. **During Chat**:
   - AI agent retrieves relevant buttons/images based on query
   - Buttons/images filtered by relevance to user's question
   - Included in AI context and response metadata

4. **In UI**:
   - ChatWidget fetches buttons/images when assistant message finishes
   - ActionButton and MessageImage components render them

## Testing the Feature

### Step 1: Scrape a Website
```bash
# Use the ingest API or dashboard to scrape a website
# Make sure the website has buttons (booking, contact, etc.) and images
```

### Step 2: Verify Extraction
Check the database to see if buttons/images were extracted:
```sql
SELECT 
  page_url,
  metadata->'buttons' as buttons,
  metadata->'images' as images
FROM website_embeddings
WHERE website_url = 'YOUR_WEBSITE_URL'
  AND (metadata->'buttons' IS NOT NULL OR metadata->'images' IS NOT NULL)
LIMIT 1;
```

### Step 3: Test in Chat
1. Open the chat widget for an agent
2. Ask questions like:
   - "How can I book an appointment?"
   - "I want to contact you"
   - "Show me your products"
3. Verify that relevant buttons/images appear below the AI response

## API Endpoints

### GET/POST `/api/v2/chat/actions`
Retrieves buttons and images for a website.

**Request:**
```json
{
  "agentId": "agent-id",
  "websiteUrl": "https://example.com",
  "query": "optional user query for filtering"
}
```

**Response:**
```json
{
  "buttons": [
    {
      "text": "Book Appointment",
      "href": "https://example.com/book",
      "actionType": "booking",
      "confidence": 0.9
    }
  ],
  "images": [
    {
      "src": "https://example.com/image.jpg",
      "alt": "Product image",
      "type": "product"
    }
  ]
}
```

## Button Action Types
- `booking`: Book, schedule, appointment, reserve
- `contact`: Contact, get in touch, call, email
- `purchase`: Buy, purchase, add to cart, checkout
- `signup`: Sign up, register, subscribe, join
- `download`: Download, get, grab
- `other`: Default for unclassified buttons

## Image Types
- `content`: Main content images
- `logo`: Brand/logo images
- `hero`: Hero/banner images
- `product`: Product images
- `decorative`: Icons, small decorative images (filtered out)
- `other`: Other image types

## Configuration

### Performance Considerations
- Image extraction adds ~2-3 seconds per page (second pass)
- Buttons extraction is fast (< 100ms)
- Consider making image extraction optional for large sites

### Filtering
- Buttons: Navigation, social share, and small buttons are filtered out
- Images: Tracking pixels, icons < 50px, and decorative images are filtered out

## Troubleshooting

### Buttons/Images Not Appearing
1. Check if website was scraped with the new code
2. Verify buttons/images exist in database metadata
3. Check browser console for errors
4. Ensure `/api/v2/chat/actions` endpoint is accessible

### Performance Issues
1. Image extraction can be slow - consider disabling for large sites
2. Reduce number of buttons/images returned (currently limited to 5 buttons, 3 images)

## Future Enhancements
- [ ] Analytics tracking for button clicks
- [ ] Custom button actions beyond opening links
- [ ] Image lightbox/expansion
- [ ] Better relevance filtering using embeddings
- [ ] Support for authentication-required actions
- [ ] Button/image caching
