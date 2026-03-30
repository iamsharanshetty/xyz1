const puppeteer = require('puppeteer');

(async () => {
    try {
        const browser = await puppeteer.launch();
        const page = await browser.newPage();

        page.on('console', msg => console.log('PAGE LOG:', msg.text()));
        page.on('pageerror', error => console.log('PAGE ERROR:', error.message));

        await page.setCookie({
            name: 'dev-auth',
            value: 'true',
            domain: 'localhost',
        });

        console.log("Navigating to http://localhost:3000/dashboard/previous-agents...");
        await page.goto('http://localhost:3000/dashboard/previous-agents', { waitUntil: 'load', timeout: 30000 });

        // Wait a tiny bit for React Hydration
        await new Promise(r => setTimeout(r, 2000));

        const bodySize = await page.evaluate(() => document.body.innerHTML.length);
        console.log("Body length:", bodySize);
        if (bodySize < 1000) {
            const bodyHtml = await page.evaluate(() => document.body.innerHTML);
            console.log("Body HTML:", bodyHtml);
        }

        await browser.close();
    } catch (e) {
        console.error("Puppeteer Script Error:", e);
    }
})();
