import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // esconde o botão "N" do Next no modo dev
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Fotos substitutas vêm do CDN do Unsplash, que já redimensiona.
    // Ao trocar pelas fotos reais, ajuste src/lib/image-loader.ts.
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
  },
  // A API (backend/) atende em /api no mesmo domínio: cookie de sessão sem CORS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://127.0.0.1:4000"}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
