import type { NextConfig } from "next";

// Configuration volontairement simple pour la démo :
// pas de cacheComponents (mode de cache avancé de Next 16), tout est rendu de façon classique.
const nextConfig: NextConfig = {
  // Le montage serveur (src/app/api/montage) copie ce dossier dans Vercel Sandbox : il doit partir avec la route
  outputFileTracingIncludes: {
    "/api/montage": ["./.remotion/**/*"],
  },
  // Turbopack recopiait mediabunny (la librairie vidéo de Remotion) dans plusieurs fichiers : il se chargeait en double
  // sur la page du storyboard (« Mediabunny was loaded twice »). Sans cette fusion, chaque module n'existe qu'une fois.
  experimental: { turbopackScopeHoisting: false },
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
