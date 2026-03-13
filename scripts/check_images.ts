import { ImageExtractor } from '../lib/services/imageExtractor';
import puppeteer from 'puppeteer';

(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    const url = 'https://example.com';
    // Let's scrape a page that has some images for testing. 
    // Maybe wikipedia or apple.com
    await page.goto('https://www.apple.com', { waitUntil: 'load' });

    const extractor = new ImageExtractor();
    const images = await extractor.extractFromPage(page, 'https://www.apple.com');

    console.log(`Extracted ${images.length} images:`);
    console.dir(images, { depth: null });

    await browser.close();
})();
