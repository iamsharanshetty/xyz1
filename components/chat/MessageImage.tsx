"use client";

import { PageImage } from "@/lib/types/extractions";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ImageIcon } from "lucide-react";

interface MessageImageProps {
  image: PageImage;
  className?: string;
  onError?: () => void;
}

export function MessageImage({ image, className, onError }: MessageImageProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const handleError = () => {
    setImageError(true);
    onError?.();
  };

  if (imageError) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-lg",
          "min-h-[80px]",
          className
        )}
        role="img"
        aria-label={image.alt || "Image failed to load"}
      >
        <div className="flex flex-col items-center gap-1.5 text-slate-400 dark:text-slate-500">
          <ImageIcon className="w-6 h-6" />
          <span className="text-[10px]">{image.alt || "Image unavailable"}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("relative w-full overflow-hidden rounded-lg", className)}>
      {/* Loading skeleton shown while image is fetching */}
      {isLoading && (
        <div className="absolute inset-0 bg-slate-200 dark:bg-slate-700 animate-pulse rounded-lg" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        alt={image.alt || image.title || ""}
        loading="lazy"
        className={cn(
          "w-full max-h-[200px] object-cover rounded-lg transition-opacity duration-300",
          isLoading ? "opacity-0" : "opacity-100"
        )}
        onLoad={() => setIsLoading(false)}
        onError={handleError}
      />
      {/* Caption — shown after load, only if meaningful */}
      {!isLoading && (image.alt || image.title) && (
        <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate px-0.5">
          {image.alt || image.title}
        </div>
      )}
    </div>
  );
}
