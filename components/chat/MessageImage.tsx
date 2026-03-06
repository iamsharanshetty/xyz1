"use client";

import { PageImage, ImageType } from "@/lib/types/extractions";
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ImageIcon } from "lucide-react";

interface MessageImageProps {
  image: PageImage;
  className?: string;
  onError?: () => void;
}

const imageTypeStyles: Record<ImageType, string> = {
  content: "rounded-lg",
  logo: "rounded",
  hero: "rounded-lg",
  product: "rounded-lg",
  decorative: "rounded",
  other: "rounded-lg",
};

export function MessageImage({ image, className, onError }: MessageImageProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const handleError = () => {
    setImageError(true);
    if (onError) onError();
  };

  if (imageError) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-gray-100 dark:bg-gray-800",
          "rounded-lg p-4 min-h-[100px]",
          className
        )}
        role="img"
        aria-label={image.alt || "Image failed to load"}
      >
        <div className="flex flex-col items-center gap-2 text-gray-500 dark:text-gray-400">
          <ImageIcon className="w-8 h-8" />
          <span className="text-xs">{image.alt || "Image unavailable"}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("relative inline-block max-w-full", className)}>
      <div className={cn("relative overflow-hidden", imageTypeStyles[image.type])}>
        <Image
          src={image.src}
          alt={image.alt || image.title || "Image"}
          width={image.dimensions?.width || 800}
          height={image.dimensions?.height || 600}
          className={cn(
            "object-contain w-full h-auto",
            "transition-opacity duration-300",
            isLoading && "opacity-0"
          )}
          onLoad={() => setIsLoading(false)}
          onError={handleError}
          unoptimized // Allow external images
          loading="lazy"
        />
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-100 dark:bg-gray-800">
            <div className="animate-pulse text-gray-400 text-sm">Loading...</div>
          </div>
        )}
      </div>
      {(image.alt || image.title) && (
        <div className="mt-2 text-xs text-gray-600 dark:text-gray-400 text-center">
          {image.alt || image.title}
        </div>
      )}
    </div>
  );
}
