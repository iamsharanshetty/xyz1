"use client";

import Link from 'next/link';
import { Facebook, Instagram, Linkedin } from 'lucide-react';

export function Footer() {
    return (
        <footer className="relative overflow-hidden bg-background">
            {/* Fading purple glow divider — the only visual separator needed */}
            <div
                className="absolute inset-x-0 top-0 h-px"
                style={{
                    background:
                        'linear-gradient(to right, transparent 0%, rgba(168,85,247,0.0) 10%, rgba(168,85,247,0.4) 35%, rgba(200,100,255,0.6) 50%, rgba(168,85,247,0.4) 65%, rgba(168,85,247,0.0) 90%, transparent 100%)',
                    boxShadow: '0 0 8px 1px rgba(168,85,247,0.15)',
                }}
            />

            <div className="relative z-10 container mx-auto px-6 py-5 flex flex-col md:flex-row items-center justify-between gap-4">
                {/* Left */}
                <div className="flex flex-col md:flex-row items-center gap-3">
                    <p className="text-xs font-medium text-muted-foreground/60 tracking-wide select-none">
                        © {new Date().getFullYear()} Alenta AI. All rights reserved.
                    </p>
                    <div className="hidden md:block w-px h-3 bg-border/40" />
                    <Link
                        href="/blog/affiliate-guide"
                        className="text-xs font-medium text-muted-foreground/60 hover:text-foreground transition-colors duration-200"
                    >
                        Affiliate Guide
                    </Link>
                </div>

                {/* Right: social icons */}
                <div className="flex items-center gap-5">
                    <Link
                        href="https://www.facebook.com/share/1GqbhJJgHh/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Facebook"
                        className="text-muted-foreground/40 hover:text-[#1877f2] transition-all duration-200 hover:scale-110"
                    >
                        <Facebook className="w-4 h-4" />
                    </Link>
                    <Link
                        href="https://www.instagram.com/alentainc/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Instagram"
                        className="text-muted-foreground/40 hover:text-[#e1306c] transition-all duration-200 hover:scale-110"
                    >
                        <Instagram className="w-4 h-4" />
                    </Link>
                    <Link
                        href="https://www.linkedin.com/company/alentainc/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="LinkedIn"
                        className="text-muted-foreground/40 hover:text-[#0a66c2] transition-all duration-200 hover:scale-110"
                    >
                        <Linkedin className="w-4 h-4" />
                    </Link>
                </div>
            </div>
        </footer>
    );
}
