"use client";
// Affiche le post Instagram source dans l'app, avec l'intégration officielle d'Instagram.
// Pas de téléchargement : c'est le lecteur d'Instagram (avec sa musique), autorisé pour tout post public.

import { useEffect } from "react";

declare global {
  interface Window { instgrm?: { Embeds: { process: () => void } } }
}

export function ReelSource({ url }: { url: string }) {
  useEffect(() => {
    if (window.instgrm) { window.instgrm.Embeds.process(); return; }
    const s = document.createElement("script");
    s.src = "https://www.instagram.com/embed.js";
    s.async = true;
    document.body.appendChild(s);
  }, [url]);

  return (
    <blockquote
      className="instagram-media"
      data-instgrm-permalink={url}
      data-instgrm-version="14"
      style={{ margin: 0, minWidth: 0, width: "100%", border: 0, borderRadius: 12 }}
    >
      <a href={url} target="_blank" rel="noreferrer">Voir le post source sur Instagram</a>
    </blockquote>
  );
}
