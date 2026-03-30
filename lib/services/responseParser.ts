/**
 * lib/services/responseParser.ts
 *
 * Parses an AI response text to extract action signals — what type of buttons
 * or images the AI is suggesting the user interact with.
 *
 * This is used as a SECONDARY scoring pass:
 *   1. Primary:   User query   → intent classifier in getButtonsAndImages()
 *   2. Secondary: AI response  → this parser
 *
 * The two signals are MERGED: whichever produces a stronger, higher-confidence
 * result wins. This means:
 *   - If the user's query is vague ("yes", "ok") but the AI response clearly
 *     says "you can book using the button below" → response signal dominates.
 *   - If both agree (user: "book", AI: "here is the booking link") → reinforced.
 *   - If only the query signal fires (AI gave a generic answer) → query wins.
 */

import { ActionType } from "@/lib/types/extractions";
import { logger } from "@/lib/utils/logger";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type ResponseIntent =
    | "booking"
    | "contact"
    | "purchase"
    | "signup"
    | "download"
    | "visual"
    | "none";

export interface ResponseSignals {
    /** The dominant action type detected in the AI response text */
    intent: ResponseIntent;

    /** Raw match scores per intent category (for debug/logging) */
    scores: Record<string, number>;

    /** Whether the AI explicitly references a CTA ("below", "button", "click here") */
    hasExplicitCTA: boolean;

    /** Whether the AI is presenting images ("here are some photos", "take a look") */
    hasVisualCue: boolean;

    /** Whether the AI mentions an action that is unavailable (hallucinated) */
    mentionsUnavailableAction: boolean;

    /** Confidence level: 0 = no signal, 1 = weak, 2 = moderate, 3+ = strong */
    confidence: number;

    /**
     * Specific button keywords the AI mentioned (e.g. "Book Now", "Contact Us").
     * Used to fuzzy-match against actual scraped button texts.
     */
    mentionedButtonKeywords: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Pattern bank
// ─────────────────────────────────────────────────────────────────────────────

interface PatternGroup {
    /** Patterns that directly indicate this intent in a response */
    signal: RegExp[];
    /** Phrases that indicate the AI is deferring action to the user ("book below", "click to book") */
    cta: RegExp[];
}

const INTENT_PATTERNS: Record<string, PatternGroup> = {
    booking: {
        signal: [
            /\bschedul(e|ing)\b/i,
            /\bbook\s*(an?\s+)?(appointment|session|slot|visit|call|meeting)\b/i,
            /\bappointment\b/i,
            /\breserv(e|ation)\b/i,
            /\bbook\s*(now|here|online|a\s+slot)\b/i,
            /\bcalendar\b/i,
            /\bavailabl(e|ility)\s+slot\b/i,
            /\bpick\s+a\s+(time|date|slot)\b/i,
        ],
        cta: [
            /\buse\s+the\s+button\s+below\b/i,
            /\bclick\s+(here|below|the\s+button)\s+(to\s+)?(book|schedule|reserve)\b/i,
            /\bbook\s+directly\b/i,
            /\bschedule\s+online\b/i,
        ],
    },

    contact: {
        signal: [
            /\bcontact\s+(us|them|our\s+team)\b/i,
            /\bget\s+in\s+touch\b/i,
            /\breach\s+out\b/i,
            /\bsend\s+(us\s+)?a\s+(message|query|request)\b/i,
            /\bfill\s+(out|in)\s+(a\s+)?(contact\s+)?form\b/i,
            /\bcall\s+(us|our)\b/i,
            /\bemail\s+(us|our\s+team)\b/i,
            /\bcontact\s+form\b/i,
            /\bcustomer\s+(service|support|care)\b/i,
            /\bour\s+team\s+(will|can)\s+(help|assist|respond)\b/i,
        ],
        cta: [
            /\buse\s+the\s+contact\s+form\s+below\b/i,
            /\bfill\s+(out|in)\s+(a\s+)?(contact\s+)?form\s+below\b/i,
            /\bclick\s+(here|below)\s+(to\s+)?contact\b/i,
            /\bsend\s+us\s+a\s+message\s+below\b/i,
            // "use the contact form below" or "contact form below"
            /\bcontact\s+form\s+below\b/i,
        ],
    },

    purchase: {
        signal: [
            /\badd\s+to\s+(your\s+)?cart\b/i,
            /\bpurchas(e|ing)\b/i,
            /\bbuy\s+(it|now|online|this)\b/i,
            /\bprice\s+(is|starts|from)\b/i,
            /\bcheck\s+out\s+(our\s+)?pricing\b/i,
            /\bpay\s+(for|online|now)\b/i,
            /\borde(r|ring)\b/i,
            /\bavailabl(e|ility)\s+(for\s+)?purchas\b/i,
            /\bplan(s)?\s+(start|starting)\s+(at|from)\b/i,
        ],
        cta: [
            /\bclick\s+(here|below)\s+(to\s+)?(buy|purchase|order|get\s+started)\b/i,
            /\badd\s+to\s+cart\s+below\b/i,
            /\bget\s+started\s+with\s+(our\s+)?(free\s+)?plan\b/i,
        ],
    },

    signup: {
        signal: [
            /\bsign\s*up\b/i,
            /\bregist(er|ration)\b/i,
            /\bcreate\s+an?\s+account\b/i,
            /\bjoin\s+(us|our|the)\b/i,
            /\bget\s+(started|access)\s+(for\s+free)?\b/i,
            /\bfree\s+trial\b/i,
            /\bonboard(ing)?\b/i,
            /\bsubscrib(e|ing)\b/i,
        ],
        cta: [
            /\bclick\s+(here|below)\s+(to\s+)?(sign\s*up|register|join)\b/i,
            /\bsign\s*up\s+below\b/i,
            /\bstart\s+your\s+(free\s+)?trial\s+below\b/i,
            // "sign up below" embedded in a sentence
            /\b(sign\s*up|register)\b.{0,30}\bbelow\b/i,
            // "no credit card required" is a strong signup CTA signal
            /\bno\s+credit\s+card\s+(required|needed)\b/i,
        ],
    },

    download: {
        signal: [
            /\bdownload\b/i,
            /\bget\s+the\s+(app|file|pdf|guide|ebook|brochure)\b/i,
            /\bbrochure\b/i,
            /\binstall\s+(the\s+)?(app|extension|plugin)\b/i,
            /\bavailabl(e|ility)\s+(on\s+)?(ios|android|app\s+store|google\s+play)\b/i,
        ],
        cta: [
            /\bdownload\s+(it\s+)?below\b/i,
            /\bclick\s+(here|below)\s+(to\s+)?(download|install|get)\b/i,
            // "download the brochure below" — brochure + below is a strong CTA
            /\bbrochure\s+below\b/i,
            /\bget\s+the\s+(pdf|guide|brochure|ebook)\s+below\b/i,
        ],
    },

    visual: {
        signal: [
            /\bhere\s+are\s+some\s+(photos|images|pictures|examples|samples)\b/i,
            /\btake\s+a\s+look\b/i,
            /\byou\s+can\s+see\b/i,
            /\bas\s+you\s+can\s+see\b/i,
            /\bcheck\s+out\s+(these|our|the)\s+(photos|images|gallery|portfolio)\b/i,
            /\bhere\s+(is|are)\s+(a\s+)?(photo|image|picture|preview|screenshot)\b/i,
            /\bshowing\b.*\b(photo|image|picture)\b/i,
            /\bbelow\s+(you\s+can\s+see|are\s+some|is\s+a)\b/i,
        ],
        cta: [],  // visual is self-contained; images appear inline
    },
};

/** Phrases that signal an explicit CTA regardless of intent */
const EXPLICIT_CTA_PATTERNS: RegExp[] = [
    /\bbutton\s+below\b/i,
    /\blink\s+below\b/i,
    /\bform\s+below\b/i,
    /\bclick\s+(here|the\s+button|below)\b/i,
    /\buse\s+the\s+(button|link|form)\s+below\b/i,
    /\byou\s+can\s+(book|contact|buy|sign\s*up|download)\s+(using|via|through|with)\s+the\b/i,
    /\bfind\s+(the\s+)?(button|link|form)\s+below\b/i,
    /\bjust\s+click\b/i,
    /\btap\s+(the\s+)?(button|link)\b/i,
    // "sign up below", "register below"
    /\b(sign\s*up|register|download|subscribe)\s+below\b/i,
    // "contact form below", "booking form below"
    /\b(contact|booking|inquiry)\s+form\s+below\b/i,
    // "no credit card required" — signup funnel language
    /\bno\s+credit\s+card\s+(required|needed)\b/i,
];

/**
 * Phrases that indicate the AI is hallucinating a feature that may not exist.
 * When detected, we should soft-suppress showing buttons (they may not match).
 */
const UNAVAILABLE_ACTION_PATTERNS: RegExp[] = [
    /\bunfortunately\b.*\b(no|not|unavailable)\b/i,
    /\bnot\s+(available|currently\s+available|offered)\b/i,
    /\bwe\s+don.t\s+(have|offer|provide|support)\b/i,
    /\bi.m\s+(sorry|afraid)\b.*\b(can.t|cannot|don.t)\b/i,
    /\bthis\s+(feature|option|service)\s+is\s+not\b/i,
];

/** Extract capitalized/quoted phrases that likely are button labels */
const BUTTON_KEYWORD_PATTERN = /["']([^"']{3,40})["']|(?:button|link|option)\s+(?:labelled?\s+)?["']?([A-Z][A-Za-z\s]{2,30})["']?/g;

// ─────────────────────────────────────────────────────────────────────────────
// Main parser
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse an AI response string to extract action/visual signals.
 *
 * @param responseText - The full text of the AI's response message
 * @returns ResponseSignals with detected intent and confidence
 */
export function parseResponseForActions(responseText: string): ResponseSignals {
    if (!responseText || responseText.trim().length === 0) {
        return {
            intent: "none",
            scores: {},
            hasExplicitCTA: false,
            hasVisualCue: false,
            mentionsUnavailableAction: false,
            confidence: 0,
            mentionedButtonKeywords: [],
        };
    }

    const scores: Record<string, number> = {};

    // Score each intent
    for (const [intent, { signal, cta }] of Object.entries(INTENT_PATTERNS)) {
        let score = 0;
        score += signal.filter(p => p.test(responseText)).length;
        // CTA phrases are stronger signals — weight them ×2
        score += cta.filter(p => p.test(responseText)).length * 2;
        scores[intent] = score;
    }

    // Determine dominant intent
    const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const topEntry = sorted.find(([, s]) => s > 0);
    const intent = (topEntry?.[0] ?? "none") as ResponseIntent;
    const topScore = topEntry?.[1] ?? 0;

    // Detect explicit CTA phrases
    const hasExplicitCTA = EXPLICIT_CTA_PATTERNS.some(p => p.test(responseText));

    // Detect visual cues
    const hasVisualCue = scores["visual"] > 0 ||
        /\b(below|above|here)\b.{0,40}\b(photo|image|picture|gallery)\b/i.test(responseText);

    // Detect hallucinated / unavailable actions
    const mentionsUnavailableAction = UNAVAILABLE_ACTION_PATTERNS.some(p => p.test(responseText));

    // Confidence scoring
    let confidence = topScore;
    if (hasExplicitCTA) confidence += 2;   // explicit CTA is strong evidence
    if (mentionsUnavailableAction) confidence = Math.max(0, confidence - 3); // deflate if AI said "not available"

    // Extract specific button keyword mentions from the response
    const mentionedButtonKeywords: string[] = [];
    let match: RegExpExecArray | null;
    const kwRegex = new RegExp(BUTTON_KEYWORD_PATTERN.source, "g");
    while ((match = kwRegex.exec(responseText)) !== null) {
        const kw = (match[1] || match[2] || "").trim();
        if (kw.length >= 3) mentionedButtonKeywords.push(kw);
    }

    logger.debug("parseResponseForActions", {
        responseLength: responseText.length,
        scores,
        intent,
        confidence,
        hasExplicitCTA,
        hasVisualCue,
        mentionsUnavailableAction,
        mentionedButtonKeywords,
    });

    return {
        intent,
        scores,
        hasExplicitCTA,
        hasVisualCue,
        mentionsUnavailableAction,
        confidence,
        mentionedButtonKeywords,
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Signal merger
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Merge a query-based intent string with response-based signals.
 *
 * Rules:
 *  - If response signals are STRONG (confidence >= 3) → response wins
 *  - If response signals are MODERATE (1-2) + align with query → query wins
 *    but isExplicitCTA flag is set (tells caller to show buttons for sure)
 *  - If response says action is unavailable → suppress all buttons
 *  - If only query fires → returns queryIntent unchanged
 *
 * @param queryIntent  - Intent from the user query scorer ("booking", "info", etc.)
 * @param queryScore   - Score produced by the query classifier for that intent
 * @param response     - Full AI response text to parse
 * @returns Merged intent and whether to force showing buttons
 */
export function mergeIntentSignals(
    queryIntent: string,
    queryScore: number,
    response: string
): { intent: string; forceShow: boolean; suppress: boolean } {
    const signals = parseResponseForActions(response);

    // Suppress if AI explicitly says the action isn't available
    if (signals.mentionsUnavailableAction && signals.confidence <= 1) {
        return { intent: queryIntent, forceShow: false, suppress: true };
    }

    // Both signals agree — reinforce
    if (signals.intent !== "none" && signals.intent === queryIntent) {
        return { intent: queryIntent, forceShow: true, suppress: false };
    }

    // Response is strong and query was genuinely open-ended → response wins.
    // NOTE: 'info' is intentionally excluded here. When a user asks an informational
    // question ("what services do you offer?"), the AI often appends a booking CTA
    // to its answer. We must NOT let that incidental mention override the user's
    // clear informational intent — it would show a booking button on every info reply.
    if (signals.confidence >= 3 && ["ambiguous", "greeting", "none"].includes(queryIntent)) {
        return { intent: signals.intent, forceShow: signals.hasExplicitCTA, suppress: false };
    }

    // 'info' queries can only be overridden when the response is overwhelmingly
    // about an action (very high confidence) AND contains an explicit CTA.
    // Threshold is deliberately high so casual booking mentions don't trigger buttons.
    if (queryIntent === "info" && signals.confidence >= 5 && signals.hasExplicitCTA && signals.intent !== "none") {
        return { intent: signals.intent, forceShow: true, suppress: false };
    }

    // Response is moderate but has an explicit CTA phrase → still show buttons,
    // UNLESS the query intent is 'info' (user asked a question; answer it, don't push CTAs).
    if (signals.hasExplicitCTA && signals.intent !== "none" && queryIntent !== "info") {
        // Use query intent if it's specific, otherwise fall back to response intent
        const bestIntent = queryScore >= 2 ? queryIntent : signals.intent;
        return { intent: bestIntent, forceShow: true, suppress: false };
    }

    // Visual cue in response: show images even if query didn't ask
    if (signals.hasVisualCue && queryIntent !== "visual") {
        return { intent: "visual", forceShow: false, suppress: false };
    }

    // Query intent takes precedence (response gave no meaningful signal)
    return { intent: queryIntent, forceShow: false, suppress: false };
}

/** Map a ResponseIntent to a ButtonAction ActionType (same values, typed check) */
export function responseIntentToActionType(intent: ResponseIntent): ActionType | null {
    const map: Partial<Record<ResponseIntent, ActionType>> = {
        booking: "booking",
        contact: "contact",
        purchase: "purchase",
        signup: "signup",
        download: "download",
    };
    return map[intent] ?? null;
}
