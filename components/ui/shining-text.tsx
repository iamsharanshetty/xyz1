"use client"

import * as React from "react"
import { motion } from "framer-motion";

interface ShiningTextProps {
    text: string;
}

export function ShiningText({ text }: ShiningTextProps) {
    return (
        <motion.div
            className="bg-[linear-gradient(110deg,#94a3b8,35%,#fff,50%,#94a3b8,75%,#94a3b8)] bg-[length:200%_100%] bg-clip-text text-sm font-medium text-transparent py-2 px-1"
            initial={{ backgroundPosition: "200% 0" }}
            animate={{ backgroundPosition: "-200% 0" }}
            transition={{
                repeat: Infinity,
                duration: 2,
                ease: "linear",
            }}
        >
            {text}
        </motion.div>
    );
}
