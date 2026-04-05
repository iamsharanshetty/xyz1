import { NextRequest, NextResponse } from "next/server";
import { validateAndSanitizeUrl } from "@/lib/utils/validation";

const DEFAULT_CONTENT_TYPE = "application/octet-stream";
const CACHE_CONTROL = "public, max-age=3600, s-maxage=3600";

function isImageContentType(contentType: string | null): boolean {
  return typeof contentType === "string" && contentType.toLowerCase().startsWith("image/");
}

function inferImageContentType(url: string): string | null {
  const lower = url.toLowerCase();
  if (lower.includes(".png")) return "image/png";
  if (lower.includes(".jpg") || lower.includes(".jpeg")) return "image/jpeg";
  if (lower.includes(".webp")) return "image/webp";
  if (lower.includes(".gif")) return "image/gif";
  if (lower.includes(".svg")) return "image/svg+xml";
  if (lower.includes(".bmp")) return "image/bmp";
  if (lower.includes(".avif")) return "image/avif";
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const rawUrl = request.nextUrl.searchParams.get("url");

    if (!rawUrl) {
      return NextResponse.json({ error: "url is required" }, { status: 400 });
    }

    const imageUrl = validateAndSanitizeUrl(rawUrl);
    const target = new URL(imageUrl);

    const upstream = await fetch(target, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        Referer: target.origin,
      },
      cache: "force-cache",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Failed to fetch image (${upstream.status})` },
        { status: upstream.status }
      );
    }

    const contentType = upstream.headers.get("content-type");
    const inferredContentType = inferImageContentType(target.href);
    
    // Some valid CDNs (Shopify, Imgix, etc) may return application/octet-stream 
    // or lack an explicit image extension. Instead of throwing 415, we trust the 
    // browser to sniff the content type.

    const body = await upstream.arrayBuffer();

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType || inferredContentType || DEFAULT_CONTENT_TYPE,
        "Cache-Control": CACHE_CONTROL,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid image request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
