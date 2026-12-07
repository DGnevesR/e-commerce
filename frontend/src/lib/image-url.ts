/** Monta a URL da imagem. Usado pelo loader do next/image e por metadados (servidor). */
export function imageUrl(src: string, width: number, quality = 75) {
  if (src.startsWith("photo-")) {
    return `https://images.unsplash.com/${src}?auto=format&fit=crop&w=${width}&q=${quality}`;
  }
  return `${src}${src.includes("?") ? "&" : "?"}w=${width}`;
}

/** URL absoluta para Open Graph e JSON-LD. */
export const absoluteImage = (src: string, width = 1200) => imageUrl(src, width);
