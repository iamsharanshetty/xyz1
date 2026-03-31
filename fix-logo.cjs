const sharp = require('sharp');
const path = require('path');

async function removeWhiteBg() {
    const inputPath = path.join(__dirname, 'public', 'logo-black.png');
    const outputPath = path.join(__dirname, 'public', 'logo-black-transparent.png');
    console.log('Processing:', inputPath);

    try {
        const { data, info } = await sharp(inputPath)
            .raw()
            .ensureAlpha()
            .toBuffer({ resolveWithObject: true });

        // Iterate over pixels to make white transparent
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            // If it's mostly white
            if (r > 240 && g > 240 && b > 240) {
                data[i + 3] = 0; // Set alpha to 0
            }
        }

        await sharp(data, {
            raw: {
                width: info.width,
                height: info.height,
                channels: 4,
            }
        }).png().toFile(outputPath);
        
        console.log('Successfully created logo-black-transparent.png');
    } catch (e) {
        console.error('Error processing image:', e);
    }
}

removeWhiteBg();
