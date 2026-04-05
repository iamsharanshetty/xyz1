import puppeteer from 'puppeteer';

async function testScrape() {
    console.log("Launching puppeteer...");
    const browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto("https://www.tomjames.com/", { waitUntil: 'networkidle2' });
    
    const imageElements = await page.$$eval('img', imgs => imgs.map(img => ({
        src: img.src,
        dataset: JSON.parse(JSON.stringify(img.dataset)),
        width: img.width,
        height: img.height,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight
    })));

    console.log("Found Raw Images:", imageElements.length);
    for (let i =0; i < Math.min(10, imageElements.length); i++) {
        console.log("Image", i, ":", imageElements[i].src);
    }
    
    await browser.close();
}
testScrape().catch(console.error);
