// lib/utils/validation.ts
import { ValidationError } from "../errors/AppError";

/**
 * Additional URL security checks to prevent SSRF attacks
 */
export function performSecurityChecks(url: string): void {
  const urlObj = new URL(url);

  // Block common cloud metadata endpoints
  const blockedHosts = [
    "169.254.169.254", // AWS metadata
    "metadata.google.internal", // GCP metadata
    "metadata.azure.com", // Azure metadata
  ];

  if (blockedHosts.includes(urlObj.hostname)) {
    throw new ValidationError(
      "Access to cloud metadata endpoints is not allowed"
    );
  }

  // Block file:// protocol
  if (urlObj.protocol === "file:") {
    throw new ValidationError("File protocol is not allowed");
  }

  // Block other dangerous protocols
  const dangerousProtocols = [
    "ftp:",
    "ftps:",
    "gopher:",
    "data:",
    "javascript:",
  ];
  if (dangerousProtocols.includes(urlObj.protocol)) {
    throw new ValidationError(`Protocol ${urlObj.protocol} is not allowed`);
  }

  // Ensure URL doesn't contain credentials
  if (urlObj.username || urlObj.password) {
    throw new ValidationError("URLs with embedded credentials are not allowed");
  }
}

/**
 * Validates and sanitizes a URL
 */
export function validateAndSanitizeUrl(url: string): string {
  if (!url || typeof url !== "string") {
    throw new ValidationError("URL is required and must be a string");
  }

  // Trim whitespace
  url = url.trim();

  // Check if it's a valid URL
  try {
    const urlObj = new URL(url);

    // Only allow http and https protocols (prevents SSRF attacks)
    if (!["http:", "https:"].includes(urlObj.protocol)) {
      throw new ValidationError("URL must use HTTP or HTTPS protocol", {
        provided: urlObj.protocol,
      });
    }

    // Block localhost and private IPs (prevents SSRF)
    const hostname = urlObj.hostname.toLowerCase();
    const blockedPatterns = [
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
      "::1",
      /^10\./,
      /^172\.(1[6-9]|2[0-9]|3[01])\./,
      /^192\.168\./,
    ];

    for (const pattern of blockedPatterns) {
      if (typeof pattern === "string") {
        if (hostname === pattern) {
          throw new ValidationError(
            "Cannot scrape localhost or private IP addresses"
          );
        }
      } else {
        if (pattern.test(hostname)) {
          throw new ValidationError("Cannot scrape private IP addresses");
        }
      }
    }
    // Add security checks
    performSecurityChecks(url);

    return urlObj.href; // Return normalized URL
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    throw new ValidationError("Invalid URL format", {
      provided: url,
    });
  }
}

/**
 * Validates maxPages parameter
 */
export function validateMaxPages(maxPages: unknown): number {
  if (maxPages === undefined || maxPages === null) {
    return parseInt(process.env.MAX_PAGES_TO_SCRAPE || "50");
  }

  const parsed = parseInt(String(maxPages));

  if (isNaN(parsed) || parsed < 1) {
    throw new ValidationError("maxPages must be a positive number");
  }

  if (parsed > 1000) {
    throw new ValidationError("maxPages cannot exceed 1000");
  }

  return parsed;
}

/**
 * Validates boolean parameter
 */
export function validateBoolean(
  value: unknown,
  defaultValue: boolean = false
): boolean {
  if (value === undefined || value === null) {
    return defaultValue;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    return defaultValue;
  }

  return defaultValue;
}

/**
 * Validates an email address
 */
export function isValidEmail(email: unknown): boolean {
  if (!email || typeof email !== "string") {
    return false;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validates a phone number (basic international format)
 */
export function isValidPhone(phone: unknown): boolean {
  if (!phone || typeof phone !== "string") {
    return false;
  }

  // Basic check: non-empty, contains only allowed characters, reasonable length
  // Covers formats like +1 234 567 8900, (234) 567-8900, 2345678900
  const phoneRegex = /^[+]?[(]?[0-9]{3,4}[)]?[-\s.]?[0-9]{3}[-\s.]?[0-9]{4,8}$/;
  return phoneRegex.test(phone.trim());
}

/**
 * Validates a company name
 */
export function isValidCompanyName(company: unknown): boolean {
  if (!company || typeof company !== "string") {
    return false;
  }
  const clean = company.trim();
  return clean.length >= 2 && clean.length <= 100;
}

/**
 * Validates an agent role
 */
export function isValidAgentRole(role: unknown): boolean {
  const allowedRoles = ["sales", "support", "training", "custom"];
  return typeof role === "string" && allowedRoles.includes(role);
}

/**
 * Validates a persona or tone setting
 */
export function isValidPersona(persona: unknown): boolean {
  if (!persona || typeof persona !== "string") {
    return false;
  }
  const clean = persona.trim();
  // Personas should be substantive enough to be useful (at least 10 chars)
  return clean.length >= 10 && clean.length <= 2000;
}

/**
 * Validates a tone setting
 */
export function isValidTone(tone: unknown): boolean {
  if (!tone || typeof tone !== "string") {
    return false;
  }
  const clean = tone.trim();
  return clean.length >= 2 && clean.length <= 100;
}

/**
 * Validates custom instructions
 */
export function isValidInstructions(instructions: unknown): boolean {
  if (!instructions || typeof instructions !== "string") {
    return false;
  }
  const clean = instructions.trim();
  // Instructions should be substantive (at least 20 chars)
  return clean.length >= 20 && clean.length <= 5000;
}

/**
 * Validates a CRM type
 */
export function isValidCrmType(type: unknown): boolean {
  const allowedTypes = ["hubspot", "salesforce"];
  return typeof type === "string" && allowedTypes.includes(type);
}

/**
 * Validates a UUID (any version, case-insensitive)
 */
export function isValidUUID(id: unknown): boolean {
  if (!id || typeof id !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/**
 * Validates an agent name: 1–100 characters, non-empty after trimming
 */
export function isValidAgentName(name: unknown): boolean {
  if (!name || typeof name !== "string") return false;
  const clean = name.trim();
  return clean.length >= 1 && clean.length <= 100;
}

/**
 * Parses and validates pagination query parameters.
 * Clamps pageSize to 1–100 and page to >= 1.
 */
export function validatePagination(
  page: unknown,
  pageSize: unknown,
  defaultPageSize = 20
): { page: number; pageSize: number } {
  const parsedPage = Math.max(1, parseInt(String(page ?? "1"), 10) || 1);
  const parsedSize = Math.min(
    100,
    Math.max(1, parseInt(String(pageSize ?? String(defaultPageSize)), 10) || defaultPageSize)
  );
  return { page: parsedPage, pageSize: parsedSize };
}

/**
 * Sanitizes a value before it is injected into a CSS string (e.g. via
 * dangerouslySetInnerHTML). Allows only characters that are valid in CSS
 * color / numeric values: hex digits, #, %, spaces, parentheses, commas,
 * dots, and hyphens. Everything else is stripped.
 *
 * @example
 * sanitizeCssValue('#1a2b3c')           // '#1a2b3c'
 * sanitizeCssValue('rgb(10, 20, 30)')   // 'rgb(10, 20, 30)'
 * sanitizeCssValue('red}body{color:red') // 'redbodycolorred'
 */
export function sanitizeCssValue(value: string): string {
  if (typeof value !== "string") return "";
  // Allowlist: hex digits, #, %, space, parens, comma, dot, hyphen, letters (for named colors / rgb/hsl)
  return value.replace(/[^a-zA-Z0-9#%\s(),.-]/g, "");
}
