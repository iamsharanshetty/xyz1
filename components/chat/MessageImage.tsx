"use client";

import { PageImage } from "@/lib/types/extractions";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ImageOff } from "lucide-react";
import { getDisplayImageSrc } from "@/lib/utils/imageProxy";

interface MessageImageProps {
  image: PageImage;
  className?: string;
  onError?: () => void;
  hideCaption?: boolean;
}

export function MessageImage({ image, className, onError, hideCaption = false }: MessageImageProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const displaySrc = getDisplayImageSrc(image.src);

  const handleError = () => {
    setImageError(true);
    setIsLoading(false);
    onError?.();
  };

  return (
    <div
      className={cn(
        "relative w-full min-h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800",
        className
      )}
    >
      {/* Shimmer skeleton — always rendered, hidden once image loads */}
      {isLoading && !imageError && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-slate-700 dark:via-slate-600 dark:to-slate-700 rounded-xl" />
      )}

      {/* Error fallback */}
      {imageError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
          <ImageOff className="w-6 h-6" />
          <span className="text-[10px] text-center px-2 leading-tight">
            {image.alt || "Image unavailable"}
          </span>
        </div>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={displaySrc}
          alt={image.alt || image.title || ""}
          className={cn(
            "w-full h-full object-cover object-top transition-opacity duration-300",
            isLoading ? "opacity-0" : "opacity-100"
          )}
          onLoad={() => setIsLoading(false)}
          onError={handleError}
        />
      )}

      {/* Caption overlay at bottom — shown after load */}
      {!isLoading && !imageError && !hideCaption && (image.alt || image.title) && (
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-2 pt-4 pb-1.5 rounded-b-xl">
          <p className="text-[10px] text-white truncate">
            {image.alt || image.title}
          </p>
        </div>
      )}
    </div>
  );
}
