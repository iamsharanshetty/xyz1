// app/api/debug/images/route.ts
// Debug endpoint: inspect stored images for a site + optionally do a live scrape
import { NextRequest, NextResponse } from "next/server";
import { EmbeddingService } from "@/lib/services/embeddings";
import { createServiceClient } from "@/lib/supabase/service";
import { logger } from "@/lib/utils/logger";

export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl.searchParams.get("url");
    const liveScrape = request.nextUrl.searchParams.get("live") === "1";

    if (!url) {
      return NextResponse.json({ error: "url parameter required" }, { status: 400 });
    }

    const supabase = createServiceClient();
    const embeddingService = new EmbeddingService();

    // 1. Fetch images from DB
    const dbImages = await embeddingService.getPageImages(url, undefined, supabase);

    // 2. Optional live scrape
    const liveImages: any[] = [];
    let liveError: string | null = null;
    if (liveScrape) {
      try {
        const { WebScraper } = await import("@/lib/services/scraper");
        const scraper = new WebScraper(url, 3);
        const pages = await scraper.scrapeWebsite();
        const seen = new Set<string>();
        for (const page of pages) {
          for (const img of (page.images || [])) {
            if (img.src && !seen.has(img.src)) {
              seen.add(img.src);
              liveImages.push({ ...img, fromPage: page.url });
            }
          }
        }
      } catch (e: any) {
        liveError = e?.message ?? String(e);
        logger.error("Debug live scrape failed", { error: e, url });
      }
    }

    return NextResponse.json({
      url,
      database: {
        count: dbImages.length,
        images: dbImages.slice(0, 20).map((img: any) => ({
          src: img.src,
          alt: img.alt,
          type: img.type,
          quality: img.metadata?.quality,
          pageUrl: img.pageUrl,
          dimensions: img.dimensions,
        })),
      },
      live: liveScrape ? {
        count: liveImages.length,
        error: liveError,
        images: liveImages.slice(0, 20).map((img: any) => ({
          src: img.src,
          alt: img.alt,
          type: img.type,
          quality: img.metadata?.quality,
          fromPage: img.fromPage,
          dimensions: img.dimensions,
        })),
      } : "not requested (add ?live=1)",
    });
  } catch (e: any) {
    logger.error("Debug images endpoint error", { error: e });
    return NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
