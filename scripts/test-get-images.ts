import { EmbeddingService } from '../lib/services/embeddings';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

async function main() {
    const service = new EmbeddingService();
    const url = 'https://www.plbeautyhouse.com';

    console.log(`Testing getPageImages for ${url}...`);
    const images = await service.getPageImages(url);

    console.log(`Returned ${images.length} images.`);
    if (images.length > 0) {
        console.log('First few images:');
        images.slice(0, 3).forEach((img, i) => console.log(`${i + 1}.`, img));
    }
}

main().catch(console.error);
