import type { NextConfig } from "next";

// Configuration volontairement simple pour la démo :
// pas de cacheComponents (mode de cache avancé de Next 16), tout est rendu de façon classique.
const nextConfig: NextConfig = {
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
