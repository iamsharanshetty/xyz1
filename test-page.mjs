import puppeteer from 'puppeteer';

(async () => {
    try {
        const browser = await puppeteer.launch();
        const page = await browser.newPage();

        await page.setCookie({
            name: 'dev-auth',
            value: 'true',
            domain: 'localhost',
        });

        const response = await page.goto('http://localhost:3000/dashboard/previous-agents', { waitUntil: 'load', timeout: 30000 });

        const title = await page.title();
        console.log("Title:", title);

        const textContent = await page.evaluate(() => {
            const el = document.querySelector('#nextjs__container_errors_desc');
            const h1 = document.querySelector('h1');
            const h2 = document.querySelector('h2');
            return {
                h1: h1?.innerText,
                h2: h2?.innerText,
                err: el?.innerText || document.body.innerText.substring(0, 500)
            }
        });
        console.dir(textContent);

        await browser.close();
    } catch (e) {
        console.error("Puppeteer Script Error:", e);
    }
})();
