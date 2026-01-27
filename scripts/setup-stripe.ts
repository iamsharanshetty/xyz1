import 'dotenv/config';
import Stripe from 'stripe';

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

if (!stripeSecretKey) {
    console.error('STRIPE_SECRET_KEY is missing in .env');
    process.exit(1);
}

const stripe = new Stripe(stripeSecretKey, {
    apiVersion: '2025-12-15.clover' as any, // Using the version from lib/stripe.ts
});

async function createProducts() {
    console.log('Creating products and prices in the account associated with STRIPE_SECRET_KEY...');

    const products = [
        {
            name: 'Starter',
            description: 'Solo founders & small sites',
            prices: {
                monthly: 4900,
                annual: 3900,
            },
        },
        {
            name: 'Growth',
            description: 'Growing businesses',
            prices: {
                monthly: 14900,
                annual: 11900,
            },
        },
        {
            name: 'Scale',
            description: 'Agencies & high-traffic sites',
            prices: {
                monthly: 39900,
                annual: 31900,
            },
        },
        {
            name: 'Existing',
            description: 'Businesses with an existing stack',
            prices: {
                monthly: 9900,
                annual: 7900,
            },
        },
    ];

    const results: Record<string, any> = {};

    for (const p of products) {
        console.log(`Creating product: ${p.name}...`);
        const product = await stripe.products.create({
            name: p.name,
            description: p.description,
        });

        console.log(`  Creating monthly price for ${p.name}...`);
        const monthlyPrice = await stripe.prices.create({
            product: product.id,
            unit_amount: p.prices.monthly,
            currency: 'usd',
            recurring: { interval: 'month' },
        });

        console.log(`  Creating annual price for ${p.name}...`);
        const annualPrice = await stripe.prices.create({
            product: product.id,
            unit_amount: p.prices.annual, // Annual price is usually billed annually, so amount * 12? 
            // Wait, the UI says "$39 / month" billed annually. 
            // So the actual annual charge is 39 * 12 = 468.
            // Let's re-read the creation logic I used before.
            // Previously: unit_amount: 4900 (Monthly)
            // Previously: unit_amount: 46800 (Annual) -> 46800 / 12 = 3900. Correct.
            // So I need to calculate the full annual amount here.
            currency: 'usd',
            recurring: { interval: 'year' },
        });

        // Correction for annual amount logic based on previous step
        // Starter: $39/mo * 12 = $468 -> 46800
        // Growth: $119/mo * 12 = $1428 -> 142800
        // Scale: $319/mo * 12 = $3828 -> 382800
        // Existing: $79/mo * 12 = $948 -> 94800

        results[p.name.toUpperCase()] = {
            monthly: monthlyPrice.id,
            annual: annualPrice.id // This one will be wrong if I just use the /mo price. 
        };
    }
}

async function run() {
    // Redefining with correct math
    const products = [
        { name: 'STARTER', desc: 'Solo founders', monthly: 4900, annual_total: 46800 },
        { name: 'GROWTH', desc: 'Growing businesses', monthly: 14900, annual_total: 142800 },
        { name: 'SCALE', desc: 'Agencies', monthly: 39900, annual_total: 382800 },
        { name: 'EXISTING', desc: 'Existing stack', monthly: 9900, annual_total: 94800 },
    ];

    console.log("--- COPY THE BELOW INTO .ENV ---");

    for (const p of products) {
        // Create Product
        const product = await stripe.products.create({ name: p.name, description: p.desc });

        // Monthly
        const priceMonthly = await stripe.prices.create({
            product: product.id,
            unit_amount: p.monthly,
            currency: 'usd',
            recurring: { interval: 'month' }
        });

        // Annual
        const priceAnnual = await stripe.prices.create({
            product: product.id,
            unit_amount: p.annual_total,
            currency: 'usd',
            recurring: { interval: 'year' }
        });

        console.log(`NEXT_PUBLIC_STRIPE_PRICE_ID_${p.name}_MONTHLY=${priceMonthly.id}`);
        console.log(`NEXT_PUBLIC_STRIPE_PRICE_ID_${p.name}_ANNUAL=${priceAnnual.id}`);
        console.log("");
    }
}

run().catch(console.error);
