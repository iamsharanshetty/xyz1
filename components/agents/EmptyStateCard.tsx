"use client";

import { GradientCard } from "@/components/ui/gradient-card";
import { Bot } from "lucide-react";
import { useRouter } from "next/navigation";

export function EmptyStateCard() {
    const router = useRouter();

    return (
        <GradientCard
            title="You Haven't Created Any Agent Yet?"
            description="Get started by creating your first Alenta AI Agent. Empower your business with professional AI representatives today."
            buttonText="Create Your First Agent"
            onButtonClick={() => router.push("/dashboard/create")}
            icon={<Bot className="w-8 h-8 text-white" />}
            className="w-full max-w-[400px]"
            containerClassName="min-h-[500px]"
        />
    );
}
