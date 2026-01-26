
const { PDFParse } = require('pdf-parse');
const fs = require('fs');

async function test() {
    try {
        const buffer = fs.readFileSync('C:\\Users\\User\\Documents\\Alenta_dumpers\\alen\\Alenta Website Content .pdf');
        const parser = new PDFParse({ verbosity: 0 });
        console.log('Parser instance created');

        console.log('Loading buffer...');
        const doc = await parser.load({ data: buffer, url: 'file:///C:/dummy.pdf' });
        console.log('Loaded. Doc keys:', Object.keys(doc || {}));

        console.log('Extracting text...');
        // getText might extract from the loaded doc
        const text = await parser.getText();
        console.log('Text extracted. Length:', text.length);
        console.log('Snippet:', text.substring(0, 100));
    } catch (e) {
        console.log('Error:', e);
    }
}

test();
