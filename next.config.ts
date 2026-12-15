import type { NextConfig } from "next";

// Configuration volontairement simple pour la démo :
// pas de cacheComponents (mode de cache avancé de Next 16), tout est rendu de façon classique.
const nextConfig: NextConfig = {
  // Le montage serveur (src/app/api/montage) copie ce dossier dans Vercel Sandbox : il doit partir avec la route
  outputFileTracingIncludes: {
    "/api/montage": ["./.remotion/**/*"],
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
