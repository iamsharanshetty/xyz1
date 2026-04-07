import * as cheerio from "cheerio";

/**
 * Data Cleaning Layer
 * Pre-processes raw HTML from the scraper/puppeteer into clean Markdown
 * before the Agent interacts with it.
 */

// Tags that add noise and should be stripped entirely
const REMOVE_TAGS = "script, style, nav, footer, header, noscript, svg, form, input, select, button, iframe, video, audio, canvas, [role='navigation'], [role='banner'], [aria-hidden='true']";

export function cleanHtmlToMarkdown(html: string): string {
  if (!html) return "";

  // If it doesn't look like HTML, return as-is
  if (!html.includes("<")) return html;

  const $ = cheerio.load(html);

  // Remove unnecessary tags
  $(REMOVE_TAGS).remove();

  let markdown = "";

  // Extract tables mapping them to markdown tables
  $("table").each((_, table) => {
    $(table).find("tr").each((i, row) => {
      const rowData: string[] = [];
      $(row).find("th, td").each((_, cell) => {
        rowData.push($(cell).text().trim().replace(/\s+/g, " "));
      });
      if (rowData.length > 0) {
        markdown += `| ${rowData.join(" | ")} |\n`;
        if (i === 0) {
          markdown += `|${rowData.map(() => "---").join("|")}|\n`;
        }
      }
    });
    markdown += "\n";
  });

  // Extract structured content: headings, paragraphs, list items
  $("h1, h2, h3, h4, h5, h6, p, li, span, div, a").each((_, el) => {
    const tagName = (el as any).tagName || (el as any).name || "";
    const text = $(el).text().trim().replace(/\s+/g, " ");
    if (!text || text.length < 3) return;

    if (tagName.startsWith("h") && tagName.length === 2) {
      const level = parseInt(tagName[1] || "1");
      markdown += `${"#".repeat(level)} ${text}\n\n`;
    } else if (tagName === "li") {
      markdown += `- ${text}\n`;
    } else if (tagName === "a") {
      const href = $(el).attr("href");
      if (href && href.startsWith("http")) {
        markdown += `[${text}](${href})\n`;
      }
    } else if (tagName === "p" || (tagName === "div" && $(el).children().length === 0)) {
      markdown += `${text}\n\n`;
    }
  });

  // Deduplicate consecutive identical lines
  const lines = markdown.split("\n");
  const deduped: string[] = [];
  for (const line of lines) {
    if (deduped.length === 0 || deduped[deduped.length - 1] !== line) {
      deduped.push(line);
    }
  }

  return deduped.join("\n").trim();
}
