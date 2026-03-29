"use client";

import Link from 'next/link';
import { Facebook, Instagram, Linkedin } from 'lucide-react';

export function Footer() {
    return (
        <footer className="relative overflow-hidden" style={{
            background: 'linear-gradient(180deg, rgba(6,2,18,0) 0%, rgba(6,2,18,0.95) 30%, #060212 100%)',
        }}>


            {/* Very faint ambient orb so it doesn't look flat */}
            <div
                className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-[80px] pointer-events-none"
                style={{
                    background: 'radial-gradient(ellipse, rgba(139,92,246,0.06) 0%, transparent 70%)',
                }}
            />

            <div className="relative z-10 container mx-auto px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex flex-col md:flex-row items-center gap-4">
                    <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.35)' }}>
                        © {new Date().getFullYear()} Alenta AI. All rights reserved.
                    </p>
                    <div className="hidden md:block w-px h-3 bg-white/10" />
                    <Link
                        href="/blog/affiliate-guide"
                        className="text-xs font-medium hover:text-white transition-colors"
                        style={{ color: 'rgba(255,255,255,0.35)' }}
                    >
                        Affiliate Guide
                    </Link>
                </div>

                {/* Social icons */}
                <div className="flex items-center gap-4">
                    <Link
                        href="https://www.facebook.com/share/1GqbhJJgHh/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Facebook"
                        className="transition-all duration-200 hover:scale-110"
                        style={{ color: 'rgba(255,255,255,0.35)' }}
                        onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.color = '#1877f2'}
                        onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.color = 'rgba(255,255,255,0.35)'}
                    >
                        <Facebook className="w-5 h-5" />
                    </Link>
                    <Link
                        href="https://www.instagram.com/alentainc/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Instagram"
                        className="transition-all duration-200 hover:scale-110"
                        style={{ color: 'rgba(255,255,255,0.35)' }}
                        onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.color = '#e1306c'}
                        onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.color = 'rgba(255,255,255,0.35)'}
                    >
                        <Instagram className="w-5 h-5" />
                    </Link>
                    <Link
                        href="https://www.linkedin.com/company/alentainc/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="LinkedIn"
                        className="transition-all duration-200 hover:scale-110"
                        style={{ color: 'rgba(255,255,255,0.35)' }}
                        onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.color = '#0a66c2'}
                        onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.color = 'rgba(255,255,255,0.35)'}
                    >
                        <Linkedin className="w-5 h-5" />
                    </Link>
                </div>
            </div>
        </footer>
    );
}
