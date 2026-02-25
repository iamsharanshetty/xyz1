"use client";

import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Minus, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { cn } from "@/lib/utils";

function FAQItem({ question, answer, isOpen, onClick }: { question: string, answer: string, isOpen: boolean, onClick: () => void }) {
    return (
        <div className="border-b border-border/40 last:border-0">
            <button
                onClick={onClick}
                className="w-full py-6 flex items-start justify-between gap-4 text-left focus:outline-none group"
            >
                <span className={cn(
                    "text-lg font-semibold tracking-tight transition-colors duration-300",
                    isOpen ? "text-primary dark:text-purple-400" : "text-foreground group-hover:text-primary/80"
                )}>
                    {question}
                </span>
                <span className={cn(
                    "mt-1 shrink-0 p-1 rounded-full transition-all duration-300",
                    isOpen ? "bg-primary/10 text-primary rotate-180" : "text-muted-foreground group-hover:text-foreground group-hover:bg-secondary"
                )}>
                    {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </span>
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className="overflow-hidden"
                    >
                        <p className="pb-6 text-muted-foreground leading-relaxed pr-8">
                            {answer}
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export function PricingFAQ() {
    const [openIndex, setOpenIndex] = useState<number | null>(0); // First one open by default

    const faqs = [
        {
            question: "What determines the right plan for me?",
            answer: "Choose based on your traffic volume, how important lead qualification is, and whether you need multi-site or agency features."
        },
        {
            question: "Do I need to redesign my website?",
            answer: "No. Alenta AI installs with one script and works on top of your existing site with out-of-the-box UI."
        },
        {
            question: "Is Alenta AI a chatbot?",
            answer: "Alenta AI is an AI website representative trained on your business content, designed to guide visitors, qualify them, and drive conversions, not just answer basic questions."
        },
        {
            question: "How fast can we go live?",
            answer: "Most sites can be live the same day once content is trained and the script is installed. The entire process takes less than 5 minutes."
        },
        {
            question: "Can I control what Alenta AI says?",
            answer: "Yes. You can set the tone, job description, special instructions, and behavioral boundaries through our Custom Persona engine."
        }
    ];

    return (
        <section className="py-24 relative overflow-hidden">
            {/* Background ambient light */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

            <div className="container mx-auto px-4 max-w-3xl relative z-10">
                <div className="flex flex-col items-center text-center mb-16 space-y-4">

                    <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">
                        Frequently Asked Questions
                    </h2>
                    <p className="text-muted-foreground text-lg max-w-xl mx-auto">
                        Everything you need to know about the product and billing.
                    </p>
                </div>

                <div className="w-full flex flex-col border-t border-border/40">
                    {faqs.map((faq, idx) => (
                        <FAQItem
                            key={idx}
                            question={faq.question}
                            answer={faq.answer}
                            isOpen={openIndex === idx}
                            onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
                        />
                    ))}
                </div>
            </div>
        </section>
    );
}
