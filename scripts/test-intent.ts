import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { AIAgentService } from '../lib/services/aiAgent';

async function main() {
    const service = new AIAgentService();
    const url = 'https://www.plbeautyhouse.com';

    const queries = [
        'what do you sell?',
        'show me some images of your products',
        'can I see pictures?',
        'where are your photos?'
    ];

    for (const q of queries) {
        console.log(`\nTesting query: "${q}"`);
        const { buttons, images } = await service.getButtonsAndImages(url, q);
        console.log(`- Buttons returned: ${buttons.length}`);
        console.log(`- Images returned:  ${images.length}`);
    }
}

main().catch(console.error);
