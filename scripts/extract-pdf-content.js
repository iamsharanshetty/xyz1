const fs = require('fs');
const { PDFParse } = require('pdf-parse');

async function extractText() {
    // Prefer the first CLI argument, otherwise fallback to local PDF
    const pdfPath = process.argv[2] || './Alenta Website Content.pdf';

    if (!fs.existsSync(pdfPath)) {
        console.error(`❌ PDF file not found at: ${pdfPath}`);
        console.error('Usage: node scripts/extract-pdf-content.js <path-to-pdf>');
        process.exit(1);
    }

    const dataBuffer = fs.readFileSync(pdfPath);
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
