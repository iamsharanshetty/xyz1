import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Decode common HTML entities */
export function decodeHTMLEntities(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/** Prettify name (e.g. irvinenails -> Irvine Nails) */
export function formatAgentName(name: string): string {
  if (!name) return "";

  // Remove common extensions
  let clean = name.replace(/\.(com|net|org|io|ai|me|co|biz|info|us|website)$/i, '');

  // Split camelCase
  clean = clean.replace(/([a-z])([A-Z])/g, '$1 $2');

  // Split on numbers
  clean = clean.replace(/([a-zA-Z])([0-9])/g, '$1 $2');
  clean = clean.replace(/([0-9])([a-zA-Z])/g, '$1 $2');

  // Handle common concatenated words (specific to nail salons or generic)
  const commonWords = [
    'Nails', 'Nail', 'Spa', 'Beauty', 'Studio', 'Salon', 'Dental', 'Auto', 'Service',
    'Medical', 'Club', 'Group', 'Inc', 'Ltd', 'Lounge', 'Clinic', 'Care', 'Center',
    'Pro', 'Tech', 'Shop', 'Store', 'House', 'Design', 'Art', 'Hair', 'Massage',
    'Therapy', 'Skin', 'Lash', 'Brows', 'Wax', 'Orange', 'Apple', 'Pizza', 'Burger',
    'Cafe', 'Coffee', 'Resto', 'Restaurant', 'Boutique', 'Mart', 'Market', 'Creative'
  ];
  commonWords.forEach(word => {
    const re = new RegExp(`([^\\s])(${word})`, 'gi');
    clean = clean.replace(re, '$1 $2');
  });

  // Capitalize first letter of each word
  return clean.split(' ').map(word => {
    if (!word) return "";
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }).join(' ').trim();
}
