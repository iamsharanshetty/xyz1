"use client";

import React, { ErrorInfo, ReactNode } from "react";
import { AlertCircle } from "lucide-react";

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
    /** Optional label shown in the default error card, e.g. "Chat Widget" */
    label?: string;
    /** Called after an error is caught — useful for logging / Sentry */
    onError?: (error: Error, info: ErrorInfo) => void;
}

interface State {
    hasError: boolean;
    error?: Error;
}

export class ErrorBoundary extends React.Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        // Forward to caller (e.g. Sentry) and log for debugging
        this.props.onError?.(error, errorInfo);
        console.error("[ErrorBoundary] Caught error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            const title = this.props.label
                ? `${this.props.label} failed to load`
                : "Something went wrong";

            return (
                <div className="flex flex-col items-center justify-center p-8 text-center bg-red-50 dark:bg-red-950/20 rounded-xl border border-red-200 dark:border-red-900/50">
                    <AlertCircle className="w-10 h-10 text-red-500 mb-4" />
                    <h2 className="text-lg font-semibold text-red-700 dark:text-red-400 mb-2">
                        {title}
                    </h2>
                    <p className="text-sm text-red-600 dark:text-red-300 max-w-md">
                        {this.state.error?.message || "An unexpected error occurred in this component."}
                    </p>
                    <button
                        onClick={() => this.setState({ hasError: false })}
                        className="mt-4 px-4 py-2 bg-red-100 dark:bg-red-900/40 hover:bg-red-200 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 rounded-lg text-sm font-medium transition-colors"
                    >
                        Try Again
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}
