import { toast } from "sonner";
import React from "react";
import { ShieldAlert } from "lucide-react";

interface ToastOptions {
    duration?: number;
    description?: string;
    action?: {
        label: string;
        onClick: () => void;
    };
}

export const showSuccess = (message: string, options?: ToastOptions) => {
    toast.success(message, {
        description: options?.description,
        duration: options?.duration || 3000,
        action: options?.action,
        className: "group-[.toaster]:bg-green-500 group-[.toaster]:text-white group-[.toaster]:border-green-600",
    });
};

export const showError = (message: string, options?: ToastOptions) => {
    // Intercept data extraction restriction errors
    const normalizedMsg = message.toLowerCase();
    if (
      normalizedMsg.includes('captcha') || 
      normalizedMsg.includes('restricted') ||
      normalizedMsg.includes('anti-bot') || 
      normalizedMsg.includes('cloudflare') || 
      normalizedMsg.includes('403') ||
      normalizedMsg.includes('access denied') ||
      normalizedMsg.includes('forbidden') ||
      normalizedMsg.includes('blocking automated access')
    ) {
      toast.error('Data Extraction Restricted', {
        description: 'The website prevented our agent from accessing its content. Some websites restrict automated information retrieval.',
        duration: 8000,
        icon: React.createElement(ShieldAlert, { className: "w-5 h-5 text-red-500" }),
        action: options?.action,
      });
      return;
    }

    toast.error(message, {
        description: options?.description,
        duration: options?.duration || 5000,
        action: options?.action,
        className: "group-[.toaster]:bg-red-500 group-[.toaster]:text-white group-[.toaster]:border-red-600",
    });
};

export const showWarning = (message: string, options?: ToastOptions) => {
    toast.warning(message, {
        description: options?.description,
        duration: options?.duration || 4000,
        action: options?.action,
        className: "group-[.toaster]:bg-yellow-500 group-[.toaster]:text-black group-[.toaster]:border-yellow-600",
    });
};

export const showInfo = (message: string, options?: ToastOptions) => {
    toast.info(message, {
        description: options?.description,
        duration: options?.duration || 3000,
        action: options?.action,
        className: "group-[.toaster]:bg-blue-500 group-[.toaster]:text-white group-[.toaster]:border-blue-600",
    });
};
