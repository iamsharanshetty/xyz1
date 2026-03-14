export function getDisplayImageSrc(src: string): string {
  if (!src) return src;

  try {
    const url = new URL(src);
    return `/api/image-proxy?url=${encodeURIComponent(url.href)}`;
  } catch {
    return src;
  }
}
