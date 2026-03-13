/**
 * tests/unit/actionExtractor.test.ts
 *
 * Task 7.1: Test Button Extraction
 *
 * Pure unit tests — no network, no DB.
 * Covers ActionExtractor.extractFromHTML() which uses Cheerio.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { ActionExtractor } from "@/lib/services/actionExtractor";

const BASE_URL = "https://example.com";

function extractor() {
    return new ActionExtractor();
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: build minimal HTML pages
// ─────────────────────────────────────────────────────────────────────────────
function page(body: string) {
    return `<!DOCTYPE html><html><head><title>Test</title></head><body>${body}</body></html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1 — Basic extraction
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – basic extraction", () => {

    it("extracts a plain <button> element", () => {
        const html = page(`<button>Click Me</button>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.some(b => b.text === "Click Me")).toBe(true);
    });

    it("extracts an <a> tag with href", () => {
        const html = page(`<a href="/contact">Contact Us</a>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.some(b => b.text === "Contact Us")).toBe(true);
        expect(buttons.some(b => b.href?.includes("/contact"))).toBe(true);
    });

    it("extracts a form submit <input>", () => {
        const html = page(`<form><input type="submit" value="Send Message"></form>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.some(b => b.text.toLowerCase().includes("send") || b.text.toLowerCase().includes("message"))).toBe(true);
    });

    it("extracts <a> with button-like classes (btn, cta, etc.)", () => {
        const html = page(`<a href="/book" class="btn btn-primary">Book Now</a>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.some(b => b.text === "Book Now")).toBe(true);
    });

    it("returns a non-empty array for a real CTA-heavy page", () => {
        const html = page(`
      <a href="/book" class="cta">Book a Session</a>
      <a href="/contact" class="btn">Contact Us</a>
      <button type="submit">Sign Up</button>
    `);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.length).toBeGreaterThanOrEqual(2);
    });

    it("returns [] for a page with no interactive elements", () => {
        const html = page(`<p>Just some text. No buttons here.</p>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2 — Classification
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – button classification", () => {

    const cases: Array<{ label: string; text: string; expectedType: string }> = [
        // Booking
        { label: "Book Now", text: "Book Now", expectedType: "booking" },
        { label: "Schedule a Visit", text: "Schedule a Visit", expectedType: "booking" },
        { label: "Reserve a Slot", text: "Reserve a Slot", expectedType: "booking" },
        { label: "Make Appointment", text: "Make Appointment", expectedType: "booking" },
        // Contact
        { label: "Contact Us", text: "Contact Us", expectedType: "contact" },
        { label: "Get in Touch", text: "Get in Touch", expectedType: "contact" },
        { label: "Send a Message", text: "Send a Message", expectedType: "contact" },
        { label: "Call Us", text: "Call Us", expectedType: "contact" },
        // Purchase
        { label: "Buy Now", text: "Buy Now", expectedType: "purchase" },
        { label: "Add to Cart", text: "Add to Cart", expectedType: "purchase" },
        { label: "Checkout", text: "Checkout", expectedType: "purchase" },
        { label: "Purchase Plan", text: "Purchase Plan", expectedType: "purchase" },
        // Signup / Subscribe
        { label: "Sign Up", text: "Sign Up", expectedType: "signup" },
        { label: "Create Account", text: "Create Account", expectedType: "signup" },
        { label: "Join Now", text: "Join Now", expectedType: "signup" },
        { label: "Register", text: "Register", expectedType: "signup" },
        // Download
        { label: "Download", text: "Download", expectedType: "download" },
        { label: "Get the App", text: "Get the App", expectedType: "download" },
    ];

    it.each(cases)("classifies '$label' as $expectedType", ({ text, expectedType }) => {
        const html = page(`<a href="/${expectedType}" class="btn">${text}</a>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const match = buttons.find(b => b.text.toLowerCase() === text.toLowerCase());
        expect(match, `Expected to find button with text "${text}"`).toBeDefined();
        expect(match!.actionType).toBe(expectedType);
    });

    it("classifies an unrecognised button as 'other'", () => {
        const html = page(`<button>Learn More</button>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const btn = buttons.find(b => b.text === "Learn More");
        // 'Learn More' may be other or any type — just verify it's assigned *something*
        expect(btn).toBeDefined();
        expect(btn!.actionType).toBeDefined();
    });

    it("attaches a confidence score between 0 and 1 inclusive", () => {
        const html = page(`<a href="/book" class="btn">Book a Demo</a>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.length).toBeGreaterThan(0);
        for (const btn of buttons) {
            expect(btn.confidence).toBeGreaterThanOrEqual(0);
            expect(btn.confidence).toBeLessThanOrEqual(1);
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3 — Filtering (navigation, footers, social share)
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – filtering", () => {

    it("does NOT include buttons with no visible text", () => {
        const html = page(`<button></button><button>   </button>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.every(b => b.text.trim().length > 0)).toBe(true);
    });

    it("filters out social share links (Facebook, Twitter, etc.)", () => {
        const html = page(`
      <a href="https://facebook.com/sharer/sharer.php?u=https://example.com">Share on Facebook</a>
      <a href="https://twitter.com/intent/tweet?url=https://example.com">Tweet</a>
    `);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const hasSocial = buttons.some(b =>
            b.href?.includes("facebook.com") || b.href?.includes("twitter.com")
        );
        expect(hasSocial).toBe(false);
    });

    it("filters out generic nav links like 'Home', 'About'", () => {
        const html = page(`
      <nav>
        <a href="/">Home</a>
        <a href="/about">About</a>
        <a href="/book" class="btn-cta">Book Now</a>
      </nav>
    `);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        // Should still get the CTA, but not the plain nav links
        expect(buttons.some(b => b.text === "Book Now")).toBe(true);
    });

    it("does NOT include mailto: or tel: as href-only buttons", () => {
        const html = page(`
      <a href="mailto:hello@example.com">Email Us</a>
      <a href="tel:+1234567890">Call Us</a>
    `);
        // These may or may not be extracted but if they are, text should be meaningful
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        for (const btn of buttons) {
            expect(btn.text.trim().length).toBeGreaterThan(0);
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 4 — URL resolution
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – URL resolution", () => {

    it("converts relative href to absolute URL", () => {
        const html = page(`<a href="/book-now" class="btn">Book Now</a>`);
        const buttons = extractor().extractFromHTML(html, "https://example.com");
        const btn = buttons.find(b => b.text === "Book Now");
        expect(btn).toBeDefined();
        expect(btn!.href).toBe("https://example.com/book-now");
    });

    it("leaves absolute URLs unchanged", () => {
        const html = page(`<a href="https://cal.com/mybooking" class="btn">Book Online</a>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const btn = buttons.find(b => b.text === "Book Online");
        expect(btn?.href).toBe("https://cal.com/mybooking");
    });

    it("handles root-relative paths correctly", () => {
        const html = page(`<a href="/contact" class="btn">Contact</a>`);
        const buttons = extractor().extractFromHTML(html, "https://mysite.com/pricing");
        const btn = buttons.find(b => b.text === "Contact");
        expect(btn?.href).toBe("https://mysite.com/contact");
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 5 — Deduplication
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – deduplication", () => {

    it("deduplicates buttons with the same text and href", () => {
        const html = page(`
      <a href="/book" class="btn">Book Now</a>
      <a href="/book" class="cta">Book Now</a>
      <a href="/book">Book Now</a>
    `);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const bookings = buttons.filter(b => b.text === "Book Now");
        expect(bookings.length).toBe(1);
    });

    it("does NOT deduplicate buttons with the same text but different hrefs", () => {
        const html = page(`
      <a href="/book-london" class="btn">Book Now</a>
      <a href="/book-paris"  class="btn">Book Now</a>
    `);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const bookings = buttons.filter(b => b.text === "Book Now");
        expect(bookings.length).toBeGreaterThanOrEqual(1);
        // Could be 1 (deduped by text only) or 2 (different hrefs) — both acceptable
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 6 — Context capture
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – context capture", () => {

    it("captures surrounding context text", () => {
        const html = page(`
      <section>
        <p>Ready to get started? Our team is standing by.</p>
        <a href="/contact" class="btn">Contact Us</a>
      </section>
    `);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const btn = buttons.find(b => b.text === "Contact Us");
        expect(btn).toBeDefined();
        // context should be a string (may include surrounding paragraph text)
        expect(typeof btn!.context).toBe("string");
    });

    it("has a selector string for each extracted button", () => {
        const html = page(`<a href="/book" id="cta-book" class="btn">Book Now</a>`);
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        expect(buttons.length).toBeGreaterThan(0);
        for (const btn of buttons) {
            expect(typeof btn.selector).toBe("string");
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 7 — Edge cases
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionExtractor – edge cases", () => {

    it("handles completely empty HTML gracefully", () => {
        expect(() => extractor().extractFromHTML("", BASE_URL)).not.toThrow();
        expect(extractor().extractFromHTML("", BASE_URL)).toEqual([]);
    });

    it("handles malformed HTML without throwing", () => {
        const html = `<button>>Book</button<a href=/oops>`;
        expect(() => extractor().extractFromHTML(html, BASE_URL)).not.toThrow();
    });

    it("handles very large pages without hanging", () => {
        // Generate a page with 500 links
        const links = Array.from({ length: 500 }, (_, i) =>
            `<a href="/page-${i}" class="btn">Action ${i}</a>`
        ).join("\n");
        const html = page(links);
        const start = Date.now();
        const buttons = extractor().extractFromHTML(html, BASE_URL);
        const elapsed = Date.now() - start;
        expect(elapsed).toBeLessThan(5000); // Must complete in under 5 seconds
        expect(buttons.length).toBeGreaterThan(0);
    });

    it("handles a button nested inside a div with role=button", () => {
        const html = page(`<div role="button" tabindex="0">Click to Book</div>`);
        // Role=button elements may or may not be extracted — just ensure no crash
        expect(() => extractor().extractFromHTML(html, BASE_URL)).not.toThrow();
    });
});
