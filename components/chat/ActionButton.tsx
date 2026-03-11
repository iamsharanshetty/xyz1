"use client";

import { ButtonAction, ActionType } from "@/lib/types/extractions";
import { ExternalLink, Calendar, Mail, ShoppingCart, UserPlus, Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface ActionButtonProps {
  button: ButtonAction;
  /** Agent's brand colour \u2014 used as the button background. */
  primaryColor?: string;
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

export function ActionButton({ button, primaryColor = "#2563eb", onClick, className }: ActionButtonProps) {
  const Icon = actionIcons[button.actionType] ?? ExternalLink;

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
        "transition-all duration-200 shadow-sm hover:shadow-md hover:brightness-90 active:scale-95",
        "focus:outline-none focus:ring-2 focus:ring-offset-2",
        className
      )}
      style={{ backgroundColor: primaryColor }}
      aria-label={`${button.actionType} action: ${button.text}`}
      title={button.href || button.text}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{button.text}</span>
      {button.href && <ExternalLink className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />}
    </button>
  );
}
