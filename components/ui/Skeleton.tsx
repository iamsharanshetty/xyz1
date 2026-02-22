import { cn } from "@/lib/utils"

function Skeleton({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn("animate-pulse rounded-md bg-muted/20 dark:bg-white/[0.05]", className)}
            {...props}
        />
    )
}

export { Skeleton }
