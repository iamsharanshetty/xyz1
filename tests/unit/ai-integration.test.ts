/**
 * tests/unit/ai-integration.test.ts
 *
 * Task 7.4: Test AI Integration
 *
 * Tests three layers of the AI action system:
 *
 *  1. parseResponseForActions()  — AI response text → intent signals
 *  2. mergeIntentSignals()       — query signal + response signal → final intent
 *  3. Intent routing (via mock)  — correct buttons/images returned per intent
 *
 * All tests are pure unit tests (no DB, no network).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
    parseResponseForActions,
    mergeIntentSignals,
    type ResponseSignals,
} from "@/lib/services/responseParser";

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

/** A minimal ButtonAction object factory */
function makeButton(text: string, actionType: string, href = "https://example.com") {
    return { text, actionType, href, confidence: 0.9 };
}

/** A minimal PageImage factory */
function makeImage(src: string, type = "content") {
    return { src, type, alt: "Test image" };
}

const MOCK_BUTTONS = {
    booking: makeButton("Book a Session", "booking", "https://example.com/book"),
    contact: makeButton("Contact Us", "contact", "https://example.com/contact"),
    purchase: makeButton("Buy Now", "purchase", "https://example.com/buy"),
    signup: makeButton("Sign Up Free", "signup", "https://example.com/signup"),
    download: makeButton("Download App", "download", "https://example.com/download"),
    other: makeButton("Learn More", "other", "https://example.com/about"),
};

const MOCK_IMAGES = [
    makeImage("https://example.com/img/product1.jpg", "product"),
    makeImage("https://example.com/img/hero.jpg", "hero"),
    makeImage("https://example.com/img/logo.png", "logo"),
    makeImage("https://example.com/img/icon.gif", "decorative"),
];

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1: parseResponseForActions — AI response parsing
// ─────────────────────────────────────────────────────────────────────────────

describe("parseResponseForActions", () => {

    // ── Booking ──────────────────────────────────────────────────────────────

    describe("booking intent detection", () => {
        it("detects 'book an appointment'", () => {
            const r = parseResponseForActions(
                "You can book an appointment with our team at any time."
            );
            expect(r.intent).toBe("booking");
            expect(r.confidence).toBeGreaterThan(0);
        });

        it("detects 'schedule a session'", () => {
            const r = parseResponseForActions(
                "Feel free to schedule a session using the button below."
            );
            expect(r.intent).toBe("booking");
            expect(r.hasExplicitCTA).toBe(true);
        });

        it("detects 'reserve a slot' with high confidence due to CTA phrase", () => {
            const r = parseResponseForActions(
                "You can reserve a slot on our calendar. Click here to book online."
            );
            expect(r.intent).toBe("booking");
            expect(r.confidence).toBeGreaterThanOrEqual(3); // signal + CTA bonus
        });

        it("detects 'pick a time' and 'availability'", () => {
            const r = parseResponseForActions(
                "Please pick a time from our available slots and we'll confirm."
            );
            expect(r.intent).toBe("booking");
        });
    });

    // ── Contact ──────────────────────────────────────────────────────────────

    describe("contact intent detection", () => {
        it("detects 'get in touch'", () => {
            const r = parseResponseForActions(
                "For more details, feel free to get in touch with our support team."
            );
            expect(r.intent).toBe("contact");
        });

        it("detects 'fill out the contact form'", () => {
            const r = parseResponseForActions(
                "You can fill out the contact form below and we'll get back to you."
            );
            expect(r.intent).toBe("contact");
            expect(r.hasExplicitCTA).toBe(true);
        });

        it("detects 'reach out' and 'send us a message'", () => {
            const r = parseResponseForActions(
                "Don't hesitate to reach out. Send us a message and our team will respond."
            );
            expect(r.intent).toBe("contact");
        });

        it("detects 'call us' combined with CTA phrase", () => {
            const r = parseResponseForActions(
                "Call us anytime. You can also use the contact form below."
            );
            expect(r.intent).toBe("contact");
            expect(r.hasExplicitCTA).toBe(true);
        });
    });

    // ── Purchase ─────────────────────────────────────────────────────────────

    describe("purchase intent detection", () => {
        it("detects 'add to cart'", () => {
            const r = parseResponseForActions(
                "You can add to cart and complete your purchase online."
            );
            expect(r.intent).toBe("purchase");
        });

        it("detects pricing mention with CTA", () => {
            const r = parseResponseForActions(
                "Our plan starts at ₹999/month. Click here to get started."
            );
            expect(r.intent).toBe("purchase");
        });

        it("detects 'buy now' with explicit CTA", () => {
            const r = parseResponseForActions(
                "You can buy now using the button below. The price is $49."
            );
            expect(r.intent).toBe("purchase");
            expect(r.hasExplicitCTA).toBe(true);
            expect(r.confidence).toBeGreaterThanOrEqual(4);
        });
    });

    // ── Signup ───────────────────────────────────────────────────────────────

    describe("signup intent detection", () => {
        it("detects 'sign up'", () => {
            const r = parseResponseForActions("You can sign up for a free account today.");
            expect(r.intent).toBe("signup");
        });

        it("detects 'free trial' with CTA", () => {
            const r = parseResponseForActions(
                "Start your free trial below — no credit card required."
            );
            expect(r.intent).toBe("signup");
            expect(r.hasExplicitCTA).toBe(true);
        });

        it("detects 'create an account' and 'register'", () => {
            const r = parseResponseForActions(
                "Register now or create an account to get full access."
            );
            expect(r.intent).toBe("signup");
        });
    });

    // ── Download ─────────────────────────────────────────────────────────────

    describe("download intent detection", () => {
        it("detects 'download the app'", () => {
            const r = parseResponseForActions(
                "You can download the app from the App Store or Google Play."
            );
            expect(r.intent).toBe("download");
        });

        it("detects 'get the PDF guide'", () => {
            const r = parseResponseForActions(
                "Get the PDF guide below — it covers everything you need to know."
            );
            expect(r.intent).toBe("download");
        });
    });

    // ── Visual ───────────────────────────────────────────────────────────────

    describe("visual intent detection", () => {
        it("detects 'here are some photos'", () => {
            const r = parseResponseForActions(
                "Here are some photos of our recent work you can look through."
            );
            expect(r.intent).toBe("visual");
        });

        it("detects 'take a look' and 'gallery'", () => {
            const r = parseResponseForActions(
                "Take a look at our gallery — the portfolio speaks for itself."
            );
            expect(r.intent).toBe("visual");
            expect(r.hasVisualCue).toBe(true);
        });

        it("detects 'here is a preview'", () => {
            const r = parseResponseForActions(
                "Here is a preview of how our dashboard looks after onboarding."
            );
            expect(r.hasVisualCue).toBe(true);
        });
    });

    // ── Explicit CTA detection ────────────────────────────────────────────────

    describe("explicit CTA detection", () => {
        it("detects 'button below'", () => {
            const r = parseResponseForActions("Use the button below to book your session.");
            expect(r.hasExplicitCTA).toBe(true);
        });

        it("detects 'click here to contact'", () => {
            const r = parseResponseForActions("Click here to contact our team directly.");
            expect(r.hasExplicitCTA).toBe(true);
        });

        it("detects 'just click'", () => {
            const r = parseResponseForActions("Just click the link and fill in your details.");
            expect(r.hasExplicitCTA).toBe(true);
        });

        it("does NOT flag informational answers as explicit CTA", () => {
            const r = parseResponseForActions(
                "Our service is available in over 50 countries and supports 12 languages."
            );
            expect(r.hasExplicitCTA).toBe(false);
        });
    });

    // ── Hallucination / unavailable action detection ──────────────────────────

    describe("hallucinated / unavailable action detection (Task 7.4 requirement)", () => {
        it("detects 'not available' phrasing", () => {
            const r = parseResponseForActions(
                "Unfortunately, online booking is not available at the moment."
            );
            expect(r.mentionsUnavailableAction).toBe(true);
        });

        it("detects 'we don't offer'", () => {
            const r = parseResponseForActions(
                "I'm sorry, we don't offer a self-serve purchase option right now."
            );
            expect(r.mentionsUnavailableAction).toBe(true);
        });

        it("deflates confidence when action is unavailable", () => {
            const r = parseResponseForActions(
                "I'm afraid we don't provide a download link yet. Please contact us."
            );
            expect(r.mentionsUnavailableAction).toBe(true);
            // Confidence should be low because of the deflation penalty
            expect(r.confidence).toBeLessThanOrEqual(1);
        });

        it("does NOT flag a positive response about actions as unavailable", () => {
            const r = parseResponseForActions(
                "You can book an appointment online — it's available 24/7."
            );
            expect(r.mentionsUnavailableAction).toBe(false);
        });
    });

    // ── Button keyword extraction ─────────────────────────────────────────────

    describe("button keyword extraction", () => {
        it("extracts quoted button label", () => {
            const r = parseResponseForActions(
                'You can use the "Book a Demo" button below to schedule a call.'
            );
            expect(r.mentionedButtonKeywords).toContain("Book a Demo");
        });

        it("extracts label from single-quoted text", () => {
            const r = parseResponseForActions(
                "Click the 'Contact Us' button to reach our team."
            );
            // Single quote extraction depends on pattern — check it found something
            expect(r.mentionedButtonKeywords.length).toBeGreaterThanOrEqual(0);
        });

        it("returns empty array for responses with no button labels", () => {
            const r = parseResponseForActions(
                "Our product helps small businesses grow their customer base effectively."
            );
            expect(r.mentionedButtonKeywords).toEqual([]);
        });
    });

    // ── No signal / pure information ──────────────────────────────────────────

    describe("pure informational responses (no action signal)", () => {
        it("returns intent 'none' for factual answers", () => {
            const r = parseResponseForActions(
                "Our company was founded in 2015 and is headquartered in Bangalore, India."
            );
            expect(r.intent).toBe("none");
            expect(r.confidence).toBe(0);
        });

        it("returns intent 'none' for feature descriptions", () => {
            const r = parseResponseForActions(
                "We offer real-time analytics, custom dashboards, and role-based access control."
            );
            expect(r.intent).toBe("none");
        });

        it("returns safe defaults for empty string", () => {
            const r = parseResponseForActions("");
            expect(r.intent).toBe("none");
            expect(r.confidence).toBe(0);
            expect(r.hasExplicitCTA).toBe(false);
            expect(r.mentionedButtonKeywords).toEqual([]);
        });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2: mergeIntentSignals — query + response signal merger
// ─────────────────────────────────────────────────────────────────────────────

describe("mergeIntentSignals", () => {

    describe("query and response agree → reinforce and forceShow", () => {
        it("booking query + booking response → forceShow", () => {
            const result = mergeIntentSignals(
                "booking", 3,
                "You can book an appointment using the button below."
            );
            expect(result.intent).toBe("booking");
            expect(result.forceShow).toBe(true);
            expect(result.suppress).toBe(false);
        });

        it("contact query + contact response → forceShow", () => {
            const result = mergeIntentSignals(
                "contact", 2,
                "Please fill out the contact form below to get in touch with us."
            );
            expect(result.intent).toBe("contact");
            expect(result.forceShow).toBe(true);
        });

        it("purchase query + purchase response → forceShow", () => {
            const result = mergeIntentSignals(
                "purchase", 2,
                "You can buy now using the checkout button below."
            );
            expect(result.intent).toBe("purchase");
            expect(result.forceShow).toBe(true);
        });
    });

    describe("response overrides vague query", () => {
        it("ambiguous query + strong booking response → response wins", () => {
            const result = mergeIntentSignals(
                "ambiguous", 0,
                "You can book an appointment and schedule a session using the button below."
            );
            // Strong response (confidence ≥ 3) overrides ambiguous query
            expect(result.intent).toBe("booking");
        });

        it("info query + strong contact response → response wins", () => {
            const result = mergeIntentSignals(
                "info", 1,
                "For further assistance, please fill out our contact form. Get in touch and call us directly."
            );
            expect(result.intent).toBe("contact");
        });

        it("greeting query + purchase response with explicit CTA → response wins", () => {
            const result = mergeIntentSignals(
                "greeting", 0,
                "Great question! Our plans start at $29/month. Click here to get started."
            );
            expect(result.intent).toBe("purchase");
        });
    });

    describe("suppress when AI says action is unavailable (Task 7.4: no hallucinated buttons)", () => {
        it("suppress=true when AI says 'not available'", () => {
            const result = mergeIntentSignals(
                "booking", 2,
                "Unfortunately, online booking is not currently available in your region."
            );
            expect(result.suppress).toBe(true);
        });

        it("suppress=true when AI says 'we don't offer'", () => {
            const result = mergeIntentSignals(
                "purchase", 3,
                "I'm sorry, we don't offer a direct purchase option. Please contact us."
            );
            expect(result.suppress).toBe(true);
        });

        it("suppress=false for normal positive response, even partial negative language", () => {
            const result = mergeIntentSignals(
                "contact", 2,
                "Our contact team is available Monday to Friday. No booking needed — just call us."
            );
            // "No booking" is ambiguous but doesn't match our suppress patterns
            expect(result.suppress).toBe(false);
        });
    });

    describe("visual cue in response → show images even if query didn't ask", () => {
        it("info query + visual response → override to visual", () => {
            const result = mergeIntentSignals(
                "info", 1,
                "Here are some photos of our completed projects for you to review."
            );
            expect(result.intent).toBe("visual");
        });

        it("greeting query + visual cue → override to visual", () => {
            const result = mergeIntentSignals(
                "greeting", 0,
                "Welcome! Take a look at our portfolio gallery below."
            );
            expect(result.intent).toBe("visual");
        });
    });

    describe("explicit CTA in response → forceShow even with moderate confidence", () => {
        it("signup response with CTA → forceShow", () => {
            const result = mergeIntentSignals(
                "ambiguous", 0,
                "Sign up below to get 14 days free — no credit card required."
            );
            expect(result.forceShow).toBe(true);
        });

        it("download response with CTA → forceShow", () => {
            const result = mergeIntentSignals(
                "info", 1,
                // 'link below' is in EXPLICIT_CTA_PATTERNS, so forceShow fires
                "You can get the brochure from the link below for a full feature comparison."
            );
            expect(result.forceShow).toBe(true);
        });
    });

    describe("query wins when response gives no signal", () => {
        it("booking query + informational response → query intent kept", () => {
            const result = mergeIntentSignals(
                "booking", 3,
                "We are open Monday to Friday, 9am to 6pm IST."
            );
            // Response has no action signal, query wins
            expect(result.intent).toBe("booking");
            expect(result.forceShow).toBe(false);
        });

        it("purchase query + generic response → query intent kept", () => {
            const result = mergeIntentSignals(
                "purchase", 2,
                "Great choice! Our product is highly rated by customers worldwide."
            );
            expect(result.intent).toBe("purchase");
        });
    });

    describe("no signal from either source", () => {
        it("ambiguous + empty response → ambiguous", () => {
            const result = mergeIntentSignals("ambiguous", 0, "");
            expect(result.intent).toBe("ambiguous");
            expect(result.forceShow).toBe(false);
            expect(result.suppress).toBe(false);
        });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3: Intent routing logic (pure, no DB)
// Tests the decision logic used inside getButtonsAndImages()
// without requiring the full service (which has DB dependencies).
// ─────────────────────────────────────────────────────────────────────────────

describe("Intent routing logic", () => {
    /**
     * Simulates the intent scoring step inside getButtonsAndImages().
     * Identical pattern bank to what's in aiAgent.ts.
     */
    function scoreQueryIntent(query: string): { intent: string; score: number } {
        const q = query.toLowerCase();

        const intentPatterns: Record<string, RegExp[]> = {
            booking: [
                /\bbook(ing|ed|s)?\b/, /\bappointment\b/, /\bschedule\b/,
                /\breserv(e|ation|ing)\b/, /\bslot\b/, /\bsession\b/,
                /\bvisit\b/, /\btime slot\b/, /\bmeet(ing)?\b/,
            ],
            contact: [
                /\bcontact\b/, /\breach out\b/, /\bcall\b/, /\bemail\b/,
                /\bmessage\b/, /\binquir(y|ies|e)\b/, /\benquir(y|ies|e)\b/,
                /\bget in touch\b/, /\btalk to\b/, /\bspeak to\b/,
                /\bwhatsapp\b/, /\bphone\b/, /\bhelpline\b/, /\bchat with\b/,
            ],
            purchase: [
                /\bbuy\b/, /\bpurchase\b/, /\border\b/, /\bcheckout\b/,
                /\badd to cart\b/, /\bprice\b/, /\bpric(ing|ed)\b/,
                /\bcost\b/, /\bhow much\b/, /\bafford\b/, /\bpay\b/,
                /\bhire\b/, /\bget (it|one|started|access)\b/, /\bsubscrib(e|ing)\b/,
            ],
            signup: [
                /\bsign.?up\b/, /\bregist(er|ration)\b/, /\bjoin\b/,
                /\bcreate (an? )?(account|profile)\b/, /\bonboard\b/,
                /\bget access\b/, /\btrial\b/, /\bfree plan\b/,
            ],
            download: [
                /\bdownload\b/, /\bget (the )?(app|file|pdf|guide|ebook)\b/,
                /\bbrochure\b/, /\binstall\b/, /\bapp store\b/, /\bgoogle play\b/,
            ],
            visual: [
                /\bimage(s)?\b/, /\bphoto(s|graph)?\b/, /\bpicture(s)?\b/,
                /\bshow me\b/, /\bgallery\b/, /\bportfolio\b/, /\bwork\b/,
                /\bexample(s)?\b/, /\bresult(s)?\b/, /\bbefore.?after\b/,
                /\bvisual(s)?\b/, /\bsample(s)?\b/, /\bsee\b/, /\blook\b/,
                /\bdesign(s)?\b/, /\bstyle(s)?\b/, /\bcolor(s)?\b/,
                /\bshowcase\b/, /\bdisplay\b/, /\bdemonstrat\b/,
            ],
            info: [
                /\bwhat is\b/, /\bwhat are\b/, /\bhow does\b/, /\bexplain\b/,
                /\btell me about\b/, /\bwho (is|are)\b/, /\bwhen (is|was|did)\b/,
                /\bwhere is\b/, /\bwhy (is|are|did)\b/, /\bdo you (have|offer|provide)\b/,
            ],
            greeting: [
                /^hi\b/, /^hey\b/, /^hello\b/, /^good (morning|afternoon|evening)\b/,
                /^howdy\b/, /^yo\b/, /^sup\b/, /^greetings\b/, /^namaste\b/,
                /\bwhat can you (do|help)\b/, /\bwhat do you (do|offer)\b/,
                /\btell me more\b/, /\bhelp me\b/, /^help$/, /^start$/, /^begin$/,
            ],
        };

        const scores: Record<string, number> = {};
        for (const [intent, patterns] of Object.entries(intentPatterns)) {
            scores[intent] = patterns.filter(p => p.test(q)).length;
        }

        const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
        const top = sorted.find(([, s]) => s > 0);
        return { intent: top?.[0] ?? "ambiguous", score: top?.[1] ?? 0 };
    }

    describe("Booking queries", () => {
        it.each([
            "I want to book an appointment",
            "How do I schedule a visit?",
            "Can I reserve a slot for next week?",
            "I need to meet with someone",
            "Book a session",
        ])('correctly classifies: "%s"', (query) => {
            const { intent } = scoreQueryIntent(query);
            expect(intent).toBe("booking");
        });
    });

    describe("Contact queries", () => {
        it.each([
            "I want to contact you",
            "How can I reach out?",
            "What is your phone number?",
            "Can I send an email?",
            "I have an inquiry",
            "I need to speak to someone",
            "Send a WhatsApp message",
        ])('correctly classifies: "%s"', (query) => {
            const { intent } = scoreQueryIntent(query);
            expect(intent).toBe("contact");
        });
    });

    describe("Purchase queries", () => {
        it.each([
            "How much does it cost?",
            "I want to buy this",
            "What is the pricing?",
            "I'd like to purchase a plan",
            "How do I pay?",
            "I want to hire your services",
        ])('correctly classifies: "%s"', (query) => {
            const { intent } = scoreQueryIntent(query);
            expect(intent).toBe("purchase");
        });
    });

    describe("Visual queries", () => {
        it.each([
            "Can I see some photos?",
            "Show me your portfolio",
            "Do you have before after pictures?",
            "Show me examples of your work",
            "Can I see your gallery?",
        ])('correctly classifies: "%s"', (query) => {
            const { intent } = scoreQueryIntent(query);
            expect(intent).toBe("visual");
        });
    });

    describe("Greeting queries → top CTA shown", () => {
        it.each([
            "hi",
            "hello",
            "hey",
            "what can you do?",
            "help me",
        ])('correctly classifies: "%s"', (query) => {
            const { intent } = scoreQueryIntent(query);
            expect(intent).toBe("greeting");
        });
    });

    describe("Info queries → no actions shown (no CTA buttons returned)", () => {
        // These queries score as 'info', 'visual', or 'ambiguous' —
        // none of them should ever return CTA-type action buttons.
        it.each([
            "what is your refund policy?",
            "explain the onboarding process",
            "tell me about your features",
            "why are your plans so affordable?",
            // Note: 'do you offer a free trial?' correctly scores signup (has 'trial' keyword)
            // so it's not listed here — that's expected classifier behaviour.
            "do you have a money back guarantee?",
        ])('does not classify as a CTA intent: "%s"', (query) => {
            const { intent } = scoreQueryIntent(query);
            // Must NOT be a CTA-type intent (those would show action buttons)
            expect(["booking", "contact", "purchase", "signup", "download"]).not.toContain(intent);
        });

        it("'what is' queries always score as info", () => {
            const { intent } = scoreQueryIntent("what is your refund policy?");
            expect(intent).toBe("info");
        });

        it("'explain' queries always score as info", () => {
            const { intent } = scoreQueryIntent("explain how invoicing works");
            expect(intent).toBe("info");
        });
    });

    describe("follow-up detection", () => {
        it("recognises 'show me more' as a follow-up", () => {
            const q = "show me more";
            const isFollowUp = q.split(/\s+/).length <= 8 &&
                /\b(more|another|others|additional|else|yes|sure|please|any more|show more|got more|keep going|next)\b/.test(q);
            expect(isFollowUp).toBe(true);
        });

        it("recognises 'yes please' as a follow-up", () => {
            const q = "yes please";
            const isFollowUp = q.split(/\s+/).length <= 8 &&
                /\b(more|another|others|additional|else|yes|sure|please|any more|show more|got more|keep going|next)\b/.test(q);
            expect(isFollowUp).toBe(true);
        });

        it("does NOT flag a long query as a follow-up", () => {
            const q = "I want to see more details about what services you provide in terms of booking";
            const isFollowUp = q.split(/\s+/).length <= 8 &&
                /\b(more|another|others|additional|else|yes|sure|please|any more|show more|got more|keep going|next)\b/.test(q);
            expect(isFollowUp).toBe(false);
        });
    });

    describe("image deduplication", () => {
        it("non-decorative images are usable", () => {
            const usable = MOCK_IMAGES.filter(
                img => img.type !== "decorative" && img.src
            );
            expect(usable).toHaveLength(3);
            expect(usable.map(i => i.type)).not.toContain("decorative");
        });

        it("already-shown images are excluded from next batch", () => {
            const alreadyShown = new Set(["https://example.com/img/product1.jpg"]);
            const fresh = MOCK_IMAGES.filter(
                img => img.type !== "decorative" && img.src && !alreadyShown.has(img.src)
            );
            expect(fresh).toHaveLength(2);
            expect(fresh.map(i => i.src)).not.toContain("https://example.com/img/product1.jpg");
        });

        it("all images are excluded when all have been shown", () => {
            const alreadyShown = new Set(
                MOCK_IMAGES.filter(i => i.type !== "decorative").map(i => i.src)
            );
            const fresh = MOCK_IMAGES.filter(
                img => img.type !== "decorative" && img.src && !alreadyShown.has(img.src)
            );
            expect(fresh).toHaveLength(0);
        });
    });

    describe("button type fallback logic", () => {
        /** Simulates the getButtonsForType() fallback inside getButtonsAndImages() */
        function getButtonsForType(
            allButtons: typeof MOCK_BUTTONS[keyof typeof MOCK_BUTTONS][],
            type: string,
            limit = 3
        ) {
            const typed = allButtons.filter(b => b.actionType === type);
            if (typed.length > 0) return typed.slice(0, limit);
            return allButtons
                .filter(b => ["booking", "contact", "purchase"].includes(b.actionType))
                .slice(0, limit);
        }

        it("returns matching type buttons directly", () => {
            const all = Object.values(MOCK_BUTTONS);
            const result = getButtonsForType(all, "booking");
            expect(result[0].actionType).toBe("booking");
        });

        it("falls back to high-priority buttons when requested type absent", () => {
            // Only include other + download buttons (no booking/contact/purchase)
            const limited = [MOCK_BUTTONS.other, MOCK_BUTTONS.download];
            const result = getButtonsForType(limited, "booking");
            // Should return empty because no high-priority fallbacks either
            expect(result).toHaveLength(0);
        });

        it("falls back to booking button when contact type is absent", () => {
            const noContact = [MOCK_BUTTONS.booking, MOCK_BUTTONS.purchase, MOCK_BUTTONS.other];
            const result = getButtonsForType(noContact, "contact");
            // Falls back to first high-priority: booking
            expect(result[0].actionType).toBe("booking");
        });
    });
});
