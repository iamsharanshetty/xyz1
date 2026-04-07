import * as cheerio from "cheerio";

export function cleanHtmlToMarkdown(html: string): string {
  if (!html) return "";
  
  const $ = cheerio.load(html);
  
  // Remove unnecessary tags
  $('script, style, nav, footer, header, noscript, svg, form, input, select').remove();
  
  let markdown = "";
  
  // Extract tables mapping them to markdown tables
  $('table').each((_, table) => {
    $(table).find('tr').each((i, row) => {
      const rowData: string[] = [];
      $(row).find('th, td').each((_, cell) => {
        rowData.push($(cell).text().trim().replace(/\s+/g, ' '));
      });
      if (rowData.length > 0) {
        markdown += `| ${rowData.join(' | ')} |\n`;
        if (i === 0) {
          markdown += `|${rowData.map(() => '---').join('|')}|\n`;
        }
      }
    });
    markdown += '\n';
  });

  // Extract paragraphs and headings
  $('h1, h2, h3, h4, h5, h6, p, li').each((_, el) => {
    // Only process top level or block relative parts, this is a simple cleaner
    const text = $(el).text().trim().replace(/\s+/g, ' ');
    if (text) {
      if (el.tagName.startsWith('h')) {
        const level = parseInt(el.tagName[1] || '1');
        markdown += `${'#'.repeat(level)} ${text}\n\n`;
      } else if (el.tagName === 'li') {
        markdown += `- ${text}\n`;
      } else {
        markdown += `${text}\n\n`;
      }
    }
  });

  return markdown;
}
