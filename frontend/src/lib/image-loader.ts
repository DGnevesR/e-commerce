"use client";

import { imageUrl } from "./image-url";

type LoaderArgs = { src: string; width: number; quality?: number };

/** Loader global do next/image (ver next.config.ts). */
export default function imageLoader({ src, width, quality }: LoaderArgs) {
  return imageUrl(src, width, quality);
}
