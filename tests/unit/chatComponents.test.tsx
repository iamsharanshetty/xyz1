/**
 * tests/unit/chatComponents.test.tsx
 *
 * Task 7.3: Test Chat Integration
 *
 * UI unit tests using jsdom + React Testing Library.
 * Tests ActionButton and MessageImage components in isolation.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ActionButton } from "@/components/chat/ActionButton";
import { MessageImage } from "@/components/chat/MessageImage";
import type { ButtonAction, PageImage } from "@/lib/types/extractions";

// ─────────────────────────────────────────────────────────────────────────────
// Mocks
// ─────────────────────────────────────────────────────────────────────────────

// Mock lucide-react icons so we don't need full SVG support in jsdom
vi.mock("lucide-react", () => ({
    ExternalLink: () => <span data-testid="icon-external" />,
    Calendar: () => <span data-testid="icon-calendar" />,
    Mail: () => <span data-testid="icon-mail" />,
    ShoppingCart: () => <span data-testid="icon-cart" />,
    UserPlus: () => <span data-testid="icon-user-plus" />,
    Download: () => <span data-testid="icon-download" />,
    ImageIcon: () => <span data-testid="icon-image" />,
}));

// Mock ConfirmDialog — we test its presence not internals
vi.mock("@/components/ui/ConfirmDialog", () => ({
    ConfirmDialog: ({ isOpen, onConfirm, onClose, title }: any) =>
        isOpen ? (
            <div data-testid="confirm-dialog" data-title={title}>
                <button data-testid="confirm-proceed" onClick={onConfirm}>Proceed</button>
                <button data-testid="confirm-cancel" onClick={onClose}>Cancel</button>
            </div>
        ) : null,
}));

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

function makeButton(overrides: Partial<ButtonAction> = {}): ButtonAction {
    return {
        text: "Book Now",
        href: "https://example.com/book",
        actionType: "booking",
        selector: "a.btn",
        context: "Ready to get started?",
        confidence: 0.95,
        ...overrides,
    };
}

function makeImage(overrides: Partial<PageImage> = {}): PageImage {
    return {
        src: "https://example.com/hero.jpg",
        alt: "Our hero image",
        type: "hero",
        context: "hero section",
        ...overrides,
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1 — ActionButton: rendering
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionButton – rendering", () => {

    it("renders the button text", () => {
        render(<ActionButton button={makeButton({ text: "Book a Session" })} />);
        expect(screen.getByText("Book a Session")).toBeInTheDocument();
    });

    it("renders the correct icon for 'booking' type (Calendar)", () => {
        render(<ActionButton button={makeButton({ actionType: "booking" })} />);
        expect(screen.getByTestId("icon-calendar")).toBeInTheDocument();
    });

    it("renders the correct icon for 'contact' type (Mail)", () => {
        render(<ActionButton button={makeButton({ actionType: "contact", text: "Contact Us" })} />);
        expect(screen.getByTestId("icon-mail")).toBeInTheDocument();
    });

    it("renders the correct icon for 'purchase' type (ShoppingCart)", () => {
        render(<ActionButton button={makeButton({ actionType: "purchase", text: "Buy Now" })} />);
        expect(screen.getByTestId("icon-cart")).toBeInTheDocument();
    });

    it("renders the correct icon for 'download' type (Download)", () => {
        render(<ActionButton button={makeButton({ actionType: "download", text: "Download" })} />);
        expect(screen.getByTestId("icon-download")).toBeInTheDocument();
    });

    it("shows ExternalLink icon when href is present", () => {
        render(<ActionButton button={makeButton({ href: "https://example.com" })} />);
        expect(screen.getByTestId("icon-external")).toBeInTheDocument();
    });

    it("does NOT show ExternalLink icon when href is absent", () => {
        render(<ActionButton button={makeButton({ href: undefined })} />);
        expect(screen.queryByTestId("icon-external")).not.toBeInTheDocument();
    });

    it("applies aria-label incorporating action type and text", () => {
        render(<ActionButton button={makeButton({ actionType: "booking", text: "Book Now" })} />);
        const btn = screen.getByRole("button");
        expect(btn).toHaveAttribute("aria-label", expect.stringContaining("booking"));
        expect(btn).toHaveAttribute("aria-label", expect.stringContaining("Book Now"));
    });

    it("applies custom className", () => {
        render(<ActionButton button={makeButton()} className="my-custom-class" />);
        const btn = screen.getByRole("button");
        expect(btn).toHaveClass("my-custom-class");
    });

    it("applies primaryColor as background style", () => {
        render(<ActionButton button={makeButton()} primaryColor="#ff5500" />);
        const btn = screen.getByRole("button");
        expect(btn).toHaveStyle({ backgroundColor: "#ff5500" });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2 — ActionButton: disabled state
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionButton – disabled state", () => {

    it("is disabled when disabled=true", () => {
        render(<ActionButton button={makeButton()} disabled />);
        expect(screen.getByRole("button")).toBeDisabled();
    });

    it("does NOT open window when clicked while disabled", () => {
        const open = vi.fn();
        vi.stubGlobal("open", open);
        render(<ActionButton button={makeButton()} disabled />);
        fireEvent.click(screen.getByRole("button"));
        expect(open).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3 — ActionButton: click behaviour (no confirmation required)
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionButton – click: non-confirmation actions", () => {

    it("calls onClick prop when provided (skips window.open)", () => {
        const onClick = vi.fn();
        const button = makeButton({ actionType: "contact", href: "https://example.com/contact" });
        render(<ActionButton button={button} onClick={onClick} />);
        fireEvent.click(screen.getByRole("button"));
        expect(onClick).toHaveBeenCalledWith(button);
    });

    it("opens href in new tab for 'contact' action (no confirmation)", () => {
        const open = vi.fn();
        vi.stubGlobal("open", open);
        render(<ActionButton button={makeButton({ actionType: "contact", href: "https://example.com/contact" })} />);
        fireEvent.click(screen.getByRole("button"));
        expect(open).toHaveBeenCalledWith("https://example.com/contact", "_blank", "noopener,noreferrer");
        vi.unstubAllGlobals();
    });

    it("opens href in new tab for 'download' action (no confirmation)", () => {
        const open = vi.fn();
        vi.stubGlobal("open", open);
        render(<ActionButton button={makeButton({ actionType: "download", href: "https://example.com/file.pdf" })} />);
        fireEvent.click(screen.getByRole("button"));
        expect(open).toHaveBeenCalledWith("https://example.com/file.pdf", "_blank", "noopener,noreferrer");
        vi.unstubAllGlobals();
    });

    it("does nothing when href is absent and no onClick", () => {
        const open = vi.fn();
        vi.stubGlobal("open", open);
        render(<ActionButton button={makeButton({ actionType: "other", href: undefined })} />);
        fireEvent.click(screen.getByRole("button"));
        expect(open).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 4 — ActionButton: confirmation dialog for sensitive actions
// ─────────────────────────────────────────────────────────────────────────────

describe("ActionButton – confirmation dialog", () => {

    it("shows confirm dialog on click for 'purchase' action", () => {
        render(<ActionButton button={makeButton({ actionType: "purchase", href: "https://example.com/buy" })} />);
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });

    it("shows confirm dialog on click for 'booking' action", () => {
        render(<ActionButton button={makeButton({ actionType: "booking", href: "https://example.com/book" })} />);
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });

    it("shows confirm dialog on click for 'signup' action", () => {
        render(<ActionButton button={makeButton({ actionType: "signup", href: "https://example.com/signup" })} />);
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    });

    it("opens window after confirming in dialog", () => {
        const open = vi.fn();
        vi.stubGlobal("open", open);
        render(<ActionButton button={makeButton({ actionType: "booking", href: "https://example.com/book" })} />);
        fireEvent.click(screen.getByRole("button"));
        fireEvent.click(screen.getByTestId("confirm-proceed"));
        expect(open).toHaveBeenCalledWith("https://example.com/book", "_blank", "noopener,noreferrer");
        vi.unstubAllGlobals();
    });

    it("does NOT open window when user cancels dialog", () => {
        const open = vi.fn();
        vi.stubGlobal("open", open);
        render(<ActionButton button={makeButton({ actionType: "purchase", href: "https://example.com/buy" })} />);
        fireEvent.click(screen.getByRole("button"));
        fireEvent.click(screen.getByTestId("confirm-cancel"));
        expect(open).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });

    it("does NOT show dialog for 'contact' action (not a sensitive action)", () => {
        render(<ActionButton button={makeButton({ actionType: "contact", href: "https://example.com/contact" })} />);
        // Contact is NOT in the confirmation list
        expect(screen.queryByTestId("confirm-dialog")).not.toBeInTheDocument();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 5 — MessageImage: rendering
// ─────────────────────────────────────────────────────────────────────────────

describe("MessageImage – rendering", () => {

    it("renders an <img> element with the correct src", () => {
        render(<MessageImage image={makeImage()} />);
        const img = screen.getByRole("img") as HTMLImageElement;
        expect(img.src).toBe("https://example.com/hero.jpg");
    });

    it("sets the alt attribute on the <img>", () => {
        render(<MessageImage image={makeImage({ alt: "A beautiful hero" })} />);
        const img = screen.getByAltText("A beautiful hero");
        expect(img).toBeInTheDocument();
    });

    it("uses title as alt text when alt is empty", () => {
        render(<MessageImage image={makeImage({ alt: "", title: "Hero shot" })} />);
        const img = screen.getByAltText("Hero shot");
        expect(img).toBeInTheDocument();
    });

    it("sets loading='lazy' on the img element", () => {
        render(<MessageImage image={makeImage()} />);
        // Grab img by src since screen.getByRole may match the skeleton too
        const img = document.querySelector("img");
        expect(img).toHaveAttribute("loading", "lazy");
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 6 — MessageImage: error handling
// ─────────────────────────────────────────────────────────────────────────────

describe("MessageImage – error handling", () => {

    it("shows fallback when image fails to load", () => {
        render(<MessageImage image={makeImage({ alt: "Broken image" })} />);
        const img = document.querySelector("img")!;
        fireEvent.error(img);
        expect(screen.getByTestId("icon-image")).toBeInTheDocument();
    });

    it("displays alt text in the fallback", () => {
        render(<MessageImage image={makeImage({ alt: "Broken image alt" })} />);
        const img = document.querySelector("img")!;
        fireEvent.error(img);
        expect(screen.getByText("Broken image alt")).toBeInTheDocument();
    });

    it("calls onError callback when image fails", () => {
        const onError = vi.fn();
        render(<MessageImage image={makeImage()} onError={onError} />);
        const img = document.querySelector("img")!;
        fireEvent.error(img);
        expect(onError).toHaveBeenCalledOnce();
    });

    it("shows 'Image unavailable' when alt is empty and image errors", () => {
        render(<MessageImage image={makeImage({ alt: "" })} />);
        const img = document.querySelector("img")!;
        fireEvent.error(img);
        expect(screen.getByText("Image unavailable")).toBeInTheDocument();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 7 — MessageImage: loading state
// ─────────────────────────────────────────────────────────────────────────────

describe("MessageImage – loading state", () => {

    it("shows loading skeleton before image loads (opacity-0 on img, skeleton visible)", () => {
        render(<MessageImage image={makeImage()} />);
        const skeleton = document.querySelector(".animate-pulse");
        expect(skeleton).toBeInTheDocument();
    });

    it("hides skeleton after image loads", () => {
        render(<MessageImage image={makeImage()} />);
        const img = document.querySelector("img")!;
        fireEvent.load(img);
        const skeleton = document.querySelector(".animate-pulse");
        expect(skeleton).not.toBeInTheDocument();
    });

    it("shows caption after image loads if alt is present", () => {
        render(<MessageImage image={makeImage({ alt: "Hero image caption" })} />);
        const img = document.querySelector("img")!;
        // Caption is hidden during load, visible after
        expect(screen.queryByText("Hero image caption")).not.toBeInTheDocument();
        fireEvent.load(img);
        expect(screen.getByText("Hero image caption")).toBeInTheDocument();
    });

    it("does NOT show caption if alt and title are both empty", () => {
        render(<MessageImage image={makeImage({ alt: "", title: "" })} />);
        const img = document.querySelector("img")!;
        fireEvent.load(img);
        // No caption element should be rendered
        const caption = document.querySelector(".text-\\[10px\\]");
        expect(caption).not.toBeInTheDocument();
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 8 — MessageImage: accessibility
// ─────────────────────────────────────────────────────────────────────────────

describe("MessageImage – accessibility (error state)", () => {

    it("error fallback has role=img", () => {
        render(<MessageImage image={makeImage({ alt: "Photo" })} />);
        const img = document.querySelector("img")!;
        fireEvent.error(img);
        // The fallback div has role="img"
        const fallback = screen.getByRole("img");
        expect(fallback).toHaveAttribute("aria-label", "Photo");
    });
});
