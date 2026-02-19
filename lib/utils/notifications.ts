import { toast } from "sonner";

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
