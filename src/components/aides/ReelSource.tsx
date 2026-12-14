"use client";
// Affiche le post Instagram source dans l'app, avec l'intégration officielle d'Instagram.
// Pas de téléchargement : c'est le lecteur d'Instagram (avec sa musique), autorisé pour tout post public.
//
// Attention : le script d'Instagram remplace le bloc par son propre lecteur (une iframe).
// Si React gérait ce bloc, il planterait en voulant le retirer (« This page couldn't load »).
// On donne donc à React une simple boîte vide, et on remplit son contenu nous-mêmes.

import { useEffect, useRef } from "react";

declare global {
  interface Window { instgrm?: { Embeds: { process: () => void } } }
}

const SCRIPT = "https://www.instagram.com/embed.js";

function echapper(texte: string): string {
  return texte.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function ReelSource({ url }: { url: string }) {
  const boite = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = boite.current;
    if (!el) return;
    const lien = echapper(url);
    el.innerHTML =
      `<blockquote class="instagram-media" data-instgrm-permalink="${lien}" data-instgrm-version="14" ` +
      `style="margin:0;min-width:0;width:100%;border:0;border-radius:12px">` +
      `<a href="${lien}" target="_blank" rel="noreferrer">Voir le post source sur Instagram</a></blockquote>`;

    if (window.instgrm) {
      window.instgrm.Embeds.process();
    } else if (!document.querySelector(`script[src="${SCRIPT}"]`)) {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      document.body.appendChild(s);
    }
    return () => { el.innerHTML = ""; };
  }, [url]);

  return <div ref={boite} className="w-full" />;
}
