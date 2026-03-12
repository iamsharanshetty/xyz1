"use client";

import React, { useState } from 'react';
import { ButtonAction, ActionType } from "@/lib/types/extractions";
import { ExternalLink, Calendar, Mail, ShoppingCart, UserPlus, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface ActionButtonProps {
  button: ButtonAction;
  /** Agent's brand colour — used as the button background. */
  primaryColor?: string;
  onClick?: (button: ButtonAction) => void;
  className?: string;
  disabled?: boolean;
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

export function ActionButton({ button, primaryColor = "#2563eb", onClick, className, disabled = false }: ActionButtonProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const Icon = actionIcons[button.actionType] ?? ExternalLink;

  // Determine if this action requires confirmation
  const requiresConfirmation = ['purchase', 'booking', 'signup', 'subscribe'].includes(button.actionType?.toLowerCase() || '');

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (disabled) return;

    if (onClick) {
      onClick(button);
      return;
    }

    if (!button.href) return;

    if (requiresConfirmation) {
      setShowConfirm(true);
    } else {
      executeAction();
    }
  };

  const executeAction = () => {
    if (button.href) {
      window.open(button.href, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        disabled={disabled}
        className={cn(
          "inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium",
          "transition-all duration-200 shadow-sm hover:shadow-md hover:brightness-90 active:scale-95",
          "focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed",
          className
        )}
        style={{ backgroundColor: primaryColor }}
        aria-label={`${button.actionType} action: ${button.text}`}
        title={button.href || button.text}
        role="button"
      >
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="truncate max-w-[200px]">{button.text}</span>
        {button.href && <ExternalLink className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />}
      </button>

      {requiresConfirmation && (
        <ConfirmDialog
          isOpen={showConfirm}
          onClose={() => setShowConfirm(false)}
          onConfirm={() => {
            setShowConfirm(false);
            executeAction();
          }}
          title={button.actionType === 'purchase' ? "Confirm Purchase Navigation" : "Confirm Navigation"}
          description={`Are you sure you want to proceed to this external ${button.actionType || 'action'} link?\n\nDestination: ${button.href}`}
          confirmText="Proceed"
          cancelText="Cancel"
          variant="info"
        />
      )}
    </>
  );
}
