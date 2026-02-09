
const fs = require('fs');
const pdfLib = require('pdf-parse');
const { pathToFileURL } = require('url');

const PDF_PATH = 'C:\\Users\\User\\Documents\\Alenta_dumpers\\alen\\Alenta Website Content .pdf';

async function main() {
    try {
        const dataBuffer = fs.readFileSync(PDF_PATH);
        const data = await pdfLib(dataBuffer);
        const text = data.text;

        console.log("--- Content Summary ---");
        console.log("Total Length:", text.length);

        // Check for key sections
        const keywords = ['Pricing', 'Plan', 'Feature', 'Service', 'Contact', 'About', 'Agent', 'Dashboard'];
        keywords.forEach(kw => {
            if (text.toLowerCase().includes(kw.toLowerCase())) {
                console.log(`✅ Contains '${kw}'`);
                // Find context
                const idx = text.toLowerCase().indexOf(kw.toLowerCase());
                console.log(`   Context: "...${text.substring(idx, idx + 100).replace(/\n/g, ' ')}..."`);
            } else {
                console.log(`❌ Missing '${kw}'`);
            }
        });

    } catch (e) {
        console.error(e);
    }
}

main();
