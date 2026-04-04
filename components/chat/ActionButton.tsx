"use client";

import React, { useState } from 'react';
import { ButtonAction, ActionType } from "@/lib/types/extractions";
import { ExternalLink, Calendar, Mail, ShoppingCart, UserPlus, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { getContrastColor, hexWithAlpha } from '@/lib/utils/colors';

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

    const textColor = primaryColor ? getContrastColor(primaryColor) : "#ffffff";
    const isLightButton = textColor === "#000";
    const buttonText = (button.text || button.actionType || "Action").trim();

    return (
      <>
        <button
          onClick={handleClick}
          disabled={disabled}
          className={cn(
            "inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold",
            "transition-all duration-200 shadow-sm hover:shadow-md hover:brightness-95 active:scale-95",
            "focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed",
            className
          )}
          style={{ 
            backgroundColor: primaryColor,
            color: textColor,
            border: isLightButton ? `1px solid ${hexWithAlpha(primaryColor, 0.2)}` : 'none',
            boxShadow: isLightButton ? `0 2px 8px rgba(0,0,0,0.05)` : `0 4px 12px ${hexWithAlpha(primaryColor, 0.25)}`
          }}
          aria-label={`${button.actionType} action: ${buttonText}`}
          title={button.href || buttonText}
          role="button"
        >
          <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" style={{ color: textColor }} aria-hidden="true" />
          <span className="truncate max-w-[200px]">{buttonText}</span>
          {button.href && <ExternalLink className="w-3 h-3 opacity-60 shrink-0" style={{ color: textColor }} aria-hidden="true" />}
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
