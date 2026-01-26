const fs = require('fs');
const { PDFParse } = require('pdf-parse');

async function extractText() {
    const dataBuffer = fs.readFileSync('C:\\Users\\User\\Documents\\Alenta_dumpers\\alen\\Alenta Website Content .pdf');
    try {
        const pdfParser = new PDFParse();
        const data = await pdfParser.parse(dataBuffer);
        console.log('---TEXT_START---');
        // Based on the source code structure, 'text' might be in pages or a main property
        console.log(JSON.stringify(data, null, 2));
        console.log('---TEXT_END---');
    } catch (error) {
        console.error('Error parsing PDF:', error);
    }
}

extractText();
