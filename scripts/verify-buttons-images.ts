#!/usr/bin/env tsx
/**
 * Quick verification script to check if buttons/images are being scraped
 * 
 * Usage:
 *   npx tsx scripts/verify-buttons-images.ts <website-url>
 * 
 * Example:
 *   npx tsx scripts/verify-buttons-images.ts https://jennpaintt.com
 */

// Load env vars for local runs (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, etc.)
import "dotenv/config";

import { EmbeddingService } from "../lib/services/embeddings";
import { createServiceClient } from "../lib/supabase/service";

async function verifyButtonsImages(websiteUrl: string) {
  console.log(`\n🔍 Verifying buttons/images for: ${websiteUrl}\n`);
  console.log("=" .repeat(60));

  const embeddingService = new EmbeddingService();
  const supabase = createServiceClient();

  try {
    // Check if embeddings exist at all
    const { data: embeddings, error: embedError } = await supabase
      .from("website_embeddings")
      .select("id, page_url, metadata")
      .eq("website_url", websiteUrl)
      .limit(5);

    if (embedError) {
      console.error("❌ Error querying database:", embedError);
      return;
    }

    if (!embeddings || embeddings.length === 0) {
      console.log("⚠️  No embeddings found for this website.");
      console.log("   → Make sure the website has been scraped first!");
      console.log("   → Run the ingestion process from the dashboard.");
      return;
    }

    console.log(`✅ Found ${embeddings.length} embedding records\n`);

    // Check metadata structure
    // Supabase JSON type is a union; cast for runtime inspection
    const hasButtons = embeddings.some((e) => (e.metadata as any)?.buttons);
    const hasImages = embeddings.some((e) => (e.metadata as any)?.images);

    console.log("📊 Metadata Status:");
    console.log(`   Buttons: ${hasButtons ? "✅ Found" : "❌ Not found"}`);
    console.log(`   Images:  ${hasImages ? "✅ Found" : "❌ Not found"}\n`);

    // Get buttons using the service method
    console.log("🔘 Retrieving buttons...");
    const buttons = await embeddingService.getPageButtons(websiteUrl, undefined, supabase);
    
    if (buttons.length > 0) {
      console.log(`✅ Found ${buttons.length} buttons:\n`);
      buttons.forEach((btn, i) => {
        console.log(`   ${i + 1}. "${btn.text}"`);
        console.log(`      Type: ${btn.actionType}`);
        console.log(`      URL:  ${btn.href || "N/A"}`);
        console.log("");
      });
    } else {
      console.log("❌ No buttons found");
      console.log("   → Check if the website has interactive buttons");
      console.log("   → Verify the scraper extracted them correctly\n");
    }

    // Get images using the service method
    console.log("🖼️  Retrieving images...");
    const images = await embeddingService.getPageImages(websiteUrl, undefined, supabase);
    
    if (images.length > 0) {
      console.log(`✅ Found ${images.length} images:\n`);
      images.slice(0, 10).forEach((img, i) => {
        console.log(`   ${i + 1}. ${img.alt || "No alt text"}`);
        console.log(`      Type: ${img.type}`);
        console.log(`      URL:  ${img.src.substring(0, 80)}${img.src.length > 80 ? "..." : ""}`);
        console.log("");
      });
      if (images.length > 10) {
        console.log(`   ... and ${images.length - 10} more images\n`);
      }
    } else {
      console.log("❌ No images found");
      console.log("   → Check if the website has images");
      console.log("   → Verify the scraper extracted them correctly\n");
    }

    // Summary
    console.log("=" .repeat(60));
    console.log("\n📋 Summary:");
    console.log(`   Total Embeddings: ${embeddings.length}`);
    console.log(`   Buttons Found:    ${buttons.length}`);
    console.log(`   Images Found:     ${images.length}`);

    if (buttons.length === 0 && images.length === 0) {
      console.log("\n⚠️  No buttons or images found!");
      console.log("\nTroubleshooting:");
      console.log("   1. Verify the website has been scraped");
      console.log("   2. Check scraper logs for extraction messages");
      console.log("   3. Verify buttons/images exist on the website");
      console.log("   4. Check database metadata structure");
    } else {
      console.log("\n✅ Buttons/images are being scraped and stored correctly!");
    }

  } catch (error) {
    console.error("\n❌ Error during verification:", error);
    if (error instanceof Error) {
      console.error("   Message:", error.message);
      console.error("   Stack:", error.stack);
    }
  }
}

// Main execution
const websiteUrl = process.argv[2];

if (!websiteUrl) {
  console.error("❌ Error: Website URL is required");
  console.log("\nUsage:");
  console.log("  npx tsx scripts/verify-buttons-images.ts <website-url>");
  console.log("\nExample:");
  console.log("  npx tsx scripts/verify-buttons-images.ts https://jennpaintt.com");
  process.exit(1);
}

verifyButtonsImages(websiteUrl)
  .then(() => {
    console.log("\n✨ Verification complete!\n");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n❌ Verification failed:", error);
    process.exit(1);
  });
