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
        const pdf = require('pdf-parse');
        const data = await pdf(dataBuffer);

        console.log('---TEXT_START---');
        // 'text' is the primary property for extracted content in pdf-parse
        console.log(data.text || JSON.stringify(data, null, 2));
        console.log('---TEXT_END---');

        console.log('✅ PDF parsing successful');
    } catch (error) {
        console.error('❌ Error parsing PDF:', error.message);
        process.exit(1);
    }
}

extractText();
