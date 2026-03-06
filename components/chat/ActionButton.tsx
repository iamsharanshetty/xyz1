"use client";

import { ButtonAction, ActionType } from "@/lib/types/extractions";
import { ExternalLink, Calendar, Mail, ShoppingCart, UserPlus, Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface ActionButtonProps {
  button: ButtonAction;
  onClick?: (button: ButtonAction) => void;
  className?: string;
}

const actionIcons: Record<ActionType, typeof ExternalLink> = {
  booking: Calendar,
  contact: Mail,
  purchase: ShoppingCart,
  signup: UserPlus,
  subscribe: UserPlus,
  download: Download,
  other: ExternalLink,
};

const actionColors: Record<ActionType, string> = {
  booking: "bg-blue-600 hover:bg-blue-700",
  contact: "bg-green-600 hover:bg-green-700",
  purchase: "bg-orange-600 hover:bg-orange-700",
  signup: "bg-purple-600 hover:bg-purple-700",
  subscribe: "bg-purple-600 hover:bg-purple-700",
  download: "bg-indigo-600 hover:bg-indigo-700",
  other: "bg-gray-600 hover:bg-gray-700",
};

export function ActionButton({ button, onClick, className }: ActionButtonProps) {
  const Icon = actionIcons[button.actionType] || ExternalLink;
  const colorClass = actionColors[button.actionType] || actionColors.other;

  const handleClick = () => {
    if (onClick) {
      onClick(button);
    } else if (button.href) {
      window.open(button.href, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <button
      onClick={handleClick}
      className={cn(
        "inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium",
        "transition-colors duration-200 shadow-sm hover:shadow-md",
        "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500",
        colorClass,
        className
      )}
      aria-label={`${button.actionType} action: ${button.text}`}
      title={button.href || button.text}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
      <span>{button.text}</span>
      {button.href && <ExternalLink className="w-3 h-3 opacity-75" aria-hidden="true" />}
    </button>
  );
}
