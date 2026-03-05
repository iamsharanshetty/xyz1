import axios from "axios";
import { getRandomUserAgent, STANDARD_HEADERS } from "@/lib/utils/userAgents";
import type { Page } from "puppeteer";
import { validateAndSanitizeUrl } from "@/lib/utils/validation";

export async function fetchSitemapUrls(websiteUrl: string, page?: Page): Promise<string[]> {
    try {
        websiteUrl = validateAndSanitizeUrl(websiteUrl);
    } catch (e: any) {
        console.warn(`Invalid websiteUrl provided to fetchSitemapUrls: ${websiteUrl}`, e.message);
        return [];
    }

    const userAgent = getRandomUserAgent();
    const config = {
        timeout: 10000,
        headers: {
            ...STANDARD_HEADERS,
            "User-Agent": userAgent,
        },
        transformResponse: [(data: any) => data],
        maxRedirects: 5,
        validateStatus: (status: number) => status < 400 || status === 202, // Allow 202 for some protections
    };

    const fetchContent = async (url: string) => {
        if (page) {
            try {
                console.log(`Fetching via browser: ${url}`);
                await page.goto(url, {
                    waitUntil: 'domcontentloaded',
                    timeout: 15000
                });

                // If it's a direct XML file, Puppeteer might wrap it in HTML (Chrome XML viewer)
                // We need strict raw XML. The best way is to fetch it from within the page context
                // which inherits the cookies/tokens from the challenge solution.
                const content = await page.evaluate(async () => {
                    return await fetch(window.location.href).then(r => r.text());
                });

                if (content.includes('sgcaptcha') || content.includes('verify you are a human')) {
                    console.log("Detected captcha on sitemap, waiting 15s...");
                    await new Promise(resolve => setTimeout(resolve, 15000));
                    return await page.evaluate(async () => {
                        return await fetch(window.location.href).then(r => r.text());
                    });
                }
                return content;
            } catch (e: any) {
                console.warn(`Browser fetch failed for ${url}:`, e.message);
            }
        }
        const response = await axios.get(url, config).catch(() => null);
        return response?.data;
    };

    const sitemapsToTry = new Set<string>();
    sitemapsToTry.add(new URL("/sitemap.xml", websiteUrl).toString());
    sitemapsToTry.add(new URL("/sitemap_index.xml", websiteUrl).toString());
    sitemapsToTry.add(new URL("/wp-sitemap.xml", websiteUrl).toString()); // WordPress 5.5+

    try {
        // 1. Try fetching robots.txt to find sitemap URLs
        const robotsUrl = new URL("/robots.txt", websiteUrl).toString();
        console.log(`Checking robots.txt at ${robotsUrl}`);
        const robotsData = await fetchContent(robotsUrl);

        if (robotsData && typeof robotsData === 'string') {
            const sitemapMatches = robotsData.matchAll(/^sitemap:\s*(.+)$/gim);
            for (const match of sitemapMatches) {
                if (match[1]) {
                    try {
                        sitemapsToTry.add(validateAndSanitizeUrl(match[1].trim()));
                    } catch {
                        // Skip invalid sitemap URLs in robots.txt
                    }
                }
            }
        }
    } catch (e) {
        console.warn("Error fetching robots.txt:", e);
    }

    const allUrls = new Set<string>();
    const MAX_URLS = 1000;
    let nestedSitemapCount = 0;
    const MAX_NESTED_SITEMAPS = 5;

    for (const sitemapUrl of sitemapsToTry) {
        if (allUrls.size >= MAX_URLS) break;

        try {
            console.log(`Fetching sitemap from ${sitemapUrl}`);
            const data = await fetchContent(sitemapUrl);

            if (typeof data !== "string" || data.includes('sgcaptcha')) continue;

            // Handle nested sitemaps (sitemapindex)
            // Note: browser content might be lowercase or include &lt; instead of <
            const locRegex = /<loc>(.*?)<\/loc>|&lt;loc&gt;(.*?)&lt;\/loc&gt;/gi;
            let match;
            while ((match = locRegex.exec(data)) !== null) {
                if (allUrls.size >= MAX_URLS) break;

                const rawUrl = (match[1] || match[2] || "").trim();
                let url = "";
                if (!rawUrl) continue;
                try {
                    url = validateAndSanitizeUrl(rawUrl);
                } catch {
                    continue; // Skip invalid URLs
                }

                if (url.endsWith('.xml')) {
                    if (nestedSitemapCount >= MAX_NESTED_SITEMAPS) {
                        console.log(`Skipping nested sitemap ${url} (limit of ${MAX_NESTED_SITEMAPS} reached)`);
                        continue;
                    }
                    nestedSitemapCount++;
                    // Recursively fetch nested sitemap (one level deep)
                    console.log(`Fetching nested sitemap (${nestedSitemapCount}/${MAX_NESTED_SITEMAPS}): ${url}`);
                    const nestedData = await fetchContent(url);
                    if (nestedData && typeof nestedData === 'string') {
                        let nestedMatch;
                        const nestedLocRegex = /<loc>(.*?)<\/loc>|&lt;loc&gt;(.*?)&lt;\/loc&gt;/gi;
                        while ((nestedMatch = nestedLocRegex.exec(nestedData)) !== null) {
                            if (allUrls.size >= MAX_URLS) break;
                            const rawNestedUrl = (nestedMatch[1] || nestedMatch[2] || "").trim();
                            if (rawNestedUrl) {
                                try {
                                    allUrls.add(validateAndSanitizeUrl(rawNestedUrl));
                                } catch {
                                    // Skip invalid nested URLs
                                }
                            }
                        }
                    }
                } else {
                    allUrls.add(url);
                }
            }
        } catch (error: any) {
            console.warn(`Failed to fetch sitemap ${sitemapUrl}:`, error.message);
        }
    }

    // Filter valid URLs and ensure they belong to the domain
    const initialHost = new URL(websiteUrl).hostname.replace('www.', '');

    const validUrls = Array.from(allUrls).filter(u => {
        try {
            const parsed = new URL(u);
            const currentHost = parsed.hostname.replace('www.', '');
            return currentHost === initialHost;
        } catch {
            return false;
        }
    });

    console.log(`Discovered ${validUrls.length} unique URLs in sitemaps`);
    return validUrls;
}
