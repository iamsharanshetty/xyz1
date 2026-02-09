'use client'

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface GradientCardProps {
    title: string;
    description: string;
    buttonText: string;
    onButtonClick?: () => void;
    icon?: React.ReactNode;
    className?: string;
    containerClassName?: string;
}

export const GradientCard = ({
    title,
    description,
    buttonText,
    onButtonClick,
    icon,
    className,
    containerClassName
}: GradientCardProps) => {
    const cardRef = useRef<HTMLDivElement>(null);
    const [isHovered, setIsHovered] = useState(false);
    const [rotation, setRotation] = useState({ x: 0, y: 0 });

    // Handle mouse movement for 3D effect
    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (cardRef.current) {
            const rect = cardRef.current.getBoundingClientRect();

            // Calculate mouse position relative to card center
            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;

            // Calculate rotation (limited range for subtle effect)
            const rotateX = -(y / rect.height) * 8; // Max 8 degrees rotation
            const rotateY = (x / rect.width) * 8; // Max 8 degrees rotation

            setRotation({ x: rotateX, y: rotateY });
        }
    };

    // Reset rotation when not hovering
    const handleMouseLeave = () => {
        setIsHovered(false);
        setRotation({ x: 0, y: 0 });
    };

    return (
        <div className={cn("flex items-center justify-center p-4", containerClassName)}>
            {/* Card container with realistic 3D effect */}
            <motion.div
                ref={cardRef}
                className={cn("relative rounded-[32px] overflow-hidden shadow-2xl", className)}
                style={{
                    width: "380px",
                    height: "480px",
                    transformStyle: "preserve-3d",
                    backgroundColor: "#0e131f",
                    boxShadow: isHovered
                        ? "0 -10px 100px 10px rgba(78, 99, 255, 0.35), 0 20px 50px rgba(0, 0, 0, 0.5)"
                        : "0 -10px 100px 10px rgba(78, 99, 255, 0.15), 0 10px 30px rgba(0, 0, 0, 0.3)",
                }}
                animate={{
                    y: isHovered ? -10 : 0,
                    rotateX: rotation.x,
                    rotateY: rotation.y,
                    perspective: 1000,
                }}
                transition={{
                    type: "spring",
                    stiffness: 260,
                    damping: 20
                }}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={handleMouseLeave}
                onMouseMove={handleMouseMove}
            >
                {/* Subtle glass reflection overlay */}
                <motion.div
                    className="absolute inset-0 z-30 pointer-events-none"
                    style={{
                        background: "linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0) 40%, rgba(255,255,255,0) 80%, rgba(255,255,255,0.05) 100%)",
                        backdropFilter: "blur(2px)",
                    }}
                    animate={{
                        opacity: isHovered ? 0.8 : 0.5,
                        rotateX: -rotation.x * 0.2,
                        rotateY: -rotation.y * 0.2,
                    }}
                    transition={{
                        duration: 0.4,
                        ease: "easeOut"
                    }}
                />

                {/* Dark background */}
                <div
                    className="absolute inset-0 z-0"
                    style={{
                        background: "linear-gradient(180deg, #020617 0%, #0f172a 100%)",
                    }}
                />

                {/* Noise texture overlay */}
                <div
                    className="absolute inset-0 opacity-[0.03] mix-blend-overlay z-10 pointer-events-none"
                    style={{
                        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='5' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
                    }}
                />

                {/* Purple/blue glow effect */}
                <motion.div
                    className="absolute bottom-0 left-0 right-0 h-2/3 z-20"
                    style={{
                        background: `
              radial-gradient(ellipse at bottom right, rgba(124, 58, 237, 0.5) -10%, rgba(124, 58, 237, 0) 70%),
              radial-gradient(ellipse at bottom left, rgba(56, 189, 248, 0.5) -10%, rgba(56, 189, 248, 0) 70%)
            `,
                        filter: "blur(40px)",
                    }}
                    animate={{
                        opacity: isHovered ? 1 : 0.8,
                        scale: isHovered ? 1.1 : 1,
                    }}
                    transition={{
                        duration: 0.4,
                        ease: "easeOut"
                    }}
                />

                {/* Enhanced bottom border glow */}
                <motion.div
                    className="absolute bottom-0 left-0 right-0 h-[1px] z-25"
                    style={{
                        background: "linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.8) 50%, transparent 100%)",
                    }}
                    animate={{
                        boxShadow: isHovered
                            ? "0 0 25px 5px rgba(139, 92, 246, 0.7), 0 0 40px 10px rgba(56, 189, 248, 0.4)"
                            : "0 0 15px 2px rgba(139, 92, 246, 0.4)",
                        opacity: isHovered ? 1 : 0.5,
                    }}
                    transition={{
                        duration: 0.4,
                        ease: "easeOut"
                    }}
                />

                {/* Card content */}
                <div className="relative flex flex-col h-full p-8 z-40">
                    {/* Icon container */}
                    <motion.div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center mb-8"
                        style={{
                            background: "linear-gradient(225deg, #1e293b 0%, #0f172a 100%)",
                            border: "1px solid rgba(255,255,255,0.1)",
                            boxShadow: "inset 1px 1px 1px rgba(255,255,255,0.1), 2px 4px 8px rgba(0,0,0,0.4)"
                        }}
                        animate={{
                            y: isHovered ? -5 : 0,
                            rotate: isHovered ? 5 : 0,
                        }}
                    >
                        {icon ? icon : (
                            <svg width="24" height="24" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path
                                    d="M8 0L10.1 5.9L16 8L10.1 10.1L8 16L5.9 10.1L0 8L5.9 5.9L8 0Z"
                                    fill="white"
                                />
                            </svg>
                        )}
                    </motion.div>

                    <div className="flex-1 space-y-4">
                        <motion.h3
                            className="text-2xl font-bold text-white tracking-tight"
                            animate={{
                                y: isHovered ? -2 : 0,
                            }}
                        >
                            {title}
                        </motion.h3>

                        <motion.p
                            className="text-slate-400 text-sm leading-relaxed font-medium"
                            animate={{
                                opacity: isHovered ? 1 : 0.8,
                            }}
                        >
                            {description}
                        </motion.p>
                    </div>

                    <motion.button
                        onClick={onButtonClick}
                        className="mt-8 w-full group relative flex items-center justify-center gap-2 h-12 rounded-xl bg-white text-slate-950 font-bold text-sm transition-all hover:bg-slate-100 active:scale-[0.98]"
                        whileHover={{ y: -2 }}
                    >
                        {buttonText}
                        <motion.svg
                            className="w-4 h-4"
                            viewBox="0 0 16 16"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            animate={{
                                x: isHovered ? 4 : 0
                            }}
                        >
                            <path
                                d="M1 8H15M15 8L8 1M15 8L8 15"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </motion.svg>
                    </motion.button>
                </div>
            </motion.div>
        </div>
    );
};
