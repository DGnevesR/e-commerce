export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Monta a URL da imagem. Usado pelo loader do next/image e por metadados (servidor). */
export function imageUrl(src: string, width: number, quality = 75) {
  if (src.startsWith("photo-")) {
    return `https://images.unsplash.com/${src}?auto=format&fit=crop&w=${width}&q=${quality}`;
  }
  // Recortes locais já estão no tamanho certo (WebP 2x); o parâmetro só diferencia o cache.
  return `${src}${src.includes("?") ? "&" : "?"}w=${width}`;
}

/** URL absoluta para Open Graph e JSON-LD. */
export const absoluteImage = (src: string, width = 1200) => {
  const url = imageUrl(src, width);
  return url.startsWith("/") ? `${SITE_URL}${url}` : url;
};
