
const fs = require('fs');
const pdf = require('pdf-parse');

const files = [
    "C:\\Users\\User\\Documents\\Alenta_dumpers\\blog\\Alenta's Blogs for website.pdf",
    "C:\\Users\\User\\Documents\\Alenta_dumpers\\blog\\WebRep Blog SEO Implementation Guide.pdf"
];

const readPdf = async (path) => {
    try {
        const dataBuffer = fs.readFileSync(path);
        const data = await pdf(dataBuffer);
        console.log(`\n\n--- CONTENT OF ${path} ---\n\n`);
        console.log(data.text);
    } catch (e) {
        console.error(`Error reading ${path}:`, e);
    }
};

(async () => {
    for (const file of files) {
        await readPdf(file);
    }
})();
