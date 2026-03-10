"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Home, Compass, ArrowLeft } from "lucide-react";

export default function NotFound() {
    return (
        <div className="relative min-h-screen bg-background flex flex-col items-center justify-center p-4 overflow-hidden selection:bg-primary/30">
            {/* Ambient Background Glows */}
            <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[20%] left-[20%] w-[40vw] h-[40vw] bg-primary/20 rounded-full blur-[100px] animate-pulse opacity-50 mix-blend-screen" />
                <div className="absolute bottom-[20%] right-[20%] w-[35vw] h-[35vw] bg-purple-500/20 rounded-full blur-[120px] animate-pulse opacity-50 mix-blend-screen" style={{ animationDelay: '2s' }} />
            </div>

            {/* Noise Texture Overlay */}
            <div className="absolute inset-0 z-[1] pointer-events-none opacity-[0.02] mix-blend-overlay">
                <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
                    <filter id="noiseFilter">
                        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
                    </filter>
                    <rect width="100%" height="100%" filter="url(#noiseFilter)" />
                </svg>
            </div>

            <div className="relative z-10 flex flex-col items-center w-full max-w-2xl text-center">
                {/* 404 Floating Number */}
                <motion.div
                    initial={{ opacity: 0, y: 30, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    className="relative mb-8"
                >
                    <div className="text-[120px] sm:text-[180px] font-black leading-none tracking-tighter text-transparent bg-clip-text bg-gradient-to-br from-foreground to-foreground/20 select-none drop-shadow-2xl">
                        404
                    </div>
                    <motion.div
                        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-primary"
                        animate={{
                            rotate: 360,
                            scale: [1, 1.1, 1]
                        }}
                        transition={{
                            rotate: { duration: 20, repeat: Infinity, ease: "linear" },
                            scale: { duration: 4, repeat: Infinity, ease: "easeInOut" }
                        }}
                    >
                        <Compass className="w-24 h-24 sm:w-32 sm:h-32 opacity-10" strokeWidth={1} />
                    </motion.div>
                </motion.div>

                {/* Text Content */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
                    className="space-y-4 mb-10"
                >
                    <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
                        Lost in cyberspace
                    </h1>
                    <p className="text-base sm:text-lg text-muted-foreground max-w-md mx-auto leading-relaxed">
                        It looks like the page you are looking for has drifted off into the digital void. Let's get you back on track.
                    </p>
                </motion.div>

                {/* Actions */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.3, ease: "easeOut" }}
                    className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto"
                >
                    <Link href="/" className="w-full sm:w-auto group">
                        <div className="relative inline-flex items-center justify-center w-full px-8 py-3.5 text-sm font-semibold text-white transition-all duration-300 ease-in-out bg-primary rounded-xl overflow-hidden hover:scale-105 hover:shadow-[0_0_40px_rgba(var(--primary),0.4)] active:scale-95">
                            <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            <Home className="w-4 h-4 mr-2" />
                            <span>Back to Homepage</span>
                        </div>
                    </Link>

                    <button
                        onClick={() => window.history.back()}
                        className="relative inline-flex items-center justify-center w-full sm:w-auto px-8 py-3.5 text-sm font-medium text-foreground transition-all duration-300 ease-in-out bg-secondary/50 border border-border/50 rounded-xl hover:bg-secondary hover:scale-105 active:scale-95 group"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2 transition-transform group-hover:-translate-x-1" />
                        <span>Go Back</span>
                    </button>
                </motion.div>
            </div>
        </div>
    );
}
