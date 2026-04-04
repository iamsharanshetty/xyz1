import { ButtonAction } from "../types/extractions";

/**
 * Deduplicates action buttons based on normalized text and destination URL.
 * Preserves the first occurrence.
 */
export function deduplicateButtons(buttons: ButtonAction[]): ButtonAction[] {
  if (!buttons || buttons.length === 0) return [];

  const seenText = new Set<string>();
  const seenUrl = new Set<string>();
  const results: ButtonAction[] = [];

  for (const button of buttons) {
    // Normalize text: lowercase, remove punctuation, trim
    const normalizedText = button.text
      .toLowerCase()
      .replace(/[!?.@#$%^&*()_+={}\[\]|\\:;"'<,>~/]/g, "")
      .trim();
    
    // Normalize URL: lowercase, remove trailing slash, remove protocol prefix for core comparison
    const normalizedUrl = button.href?.toLowerCase().trim().replace(/\/$/, "") || "";
    
    // Skip deduplication for empty buttons or those without text
    if (!normalizedText) continue;

    // Check for duplicates
    // 1. Exact text match (normalized)
    // 2. Exact URL match (if present)
    if (seenText.has(normalizedText)) {
      continue;
    }

    if (normalizedUrl && seenUrl.has(normalizedUrl)) {
      continue;
    }

    // Mark as seen and add to results
    seenText.add(normalizedText);
    if (normalizedUrl) {
      seenUrl.add(normalizedUrl);
    }
    
    results.push(button);
  }

  return results;
}
