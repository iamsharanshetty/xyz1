import { ActionExtractor } from '../lib/services/actionExtractor';
import puppeteer from 'puppeteer';

(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    await page.goto('https://www.apple.com', { waitUntil: 'load' });

    const extractor = new ActionExtractor();
    const actions = await extractor.extractFromPage(page, 'https://www.apple.com');

    console.log(`Extracted ${actions.length} actions`);

    await browser.close();
})();
