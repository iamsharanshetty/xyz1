"use client";

import { cn } from "@/lib/utils";
import { motion, AnimatePresence, Transition, Variants } from "framer-motion";
import { useState, useEffect, Children, useMemo } from "react";

type TextLoopProps = {
    children: React.ReactNode[];
    className?: string;
    interval?: number | number[];
    transition?: Transition;
    variants?: Variants;
    onIndexChange?: (index: number) => void;
};

export function TextLoop({
    children,
    className,
    interval = 2,
    transition = { duration: 0.3 },
    variants,
    onIndexChange,
}: TextLoopProps) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const items = useMemo(() => Children.toArray(children), [children]);

    useEffect(() => {
        const getInterval = (index: number) => {
            if (Array.isArray(interval)) {
                return (interval[index] || interval[interval.length - 1] || 2) * 1000;
            }
            return interval * 1000;
        };

        const timeoutId = setTimeout(() => {
            setCurrentIndex((current) => {
                const next = (current + 1) % items.length;
                onIndexChange?.(next);
                return next;
            });
        }, getInterval(currentIndex));

        return () => clearTimeout(timeoutId);
    }, [currentIndex, items.length, interval, onIndexChange]);

    const motionVariants: Variants = {
        initial: { y: 20, opacity: 0 },
        animate: { y: 0, opacity: 1 },
        exit: { y: -20, opacity: 0 },
    };

    return (
        <div className={cn("relative inline-block whitespace-nowrap", className)}>
            <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                    key={currentIndex}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={transition}
                    variants={variants || motionVariants}
                >
                    {items[currentIndex]}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
