import Link from 'next/link';
import { Facebook, Instagram, Linkedin } from 'lucide-react';

export function Footer() {
    return (
        <footer className="bg-slate-50 dark:bg-slate-950 py-12 border-t border-slate-200 dark:border-slate-800">
            <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="text-center md:text-left text-slate-500 dark:text-slate-400">
                    <p>© {new Date().getFullYear()} Alenta AI. All rights reserved.</p>
                </div>

                <div className="flex items-center gap-6">
                    <Link
                        href="https://www.facebook.com/share/1GqbhJJgHh/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                        aria-label="Facebook"
                    >
                        <Facebook className="size-5" />
                    </Link>
                    <Link
                        href="https://www.instagram.com/alentainc/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-pink-600 dark:hover:text-pink-400 transition-colors"
                        aria-label="Instagram"
                    >
                        <Instagram className="size-5" />
                    </Link>
                    <Link
                        href="https://www.linkedin.com/company/alentainc/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-blue-700 dark:hover:text-blue-500 transition-colors"
                        aria-label="LinkedIn"
                    >
                        <Linkedin className="size-5" />
                    </Link>
                </div>
            </div>
        </footer>
    );
}
