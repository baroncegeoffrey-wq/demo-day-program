"use client";
// Affiche le post Instagram source dans l'app, avec l'intégration officielle d'Instagram.
// Pas de téléchargement : c'est le lecteur d'Instagram (avec sa musique), autorisé pour tout post public.
//
// Attention : le script d'Instagram remplace le bloc par son propre lecteur (une iframe).
// Si React gérait ce bloc, il planterait en voulant le retirer (« This page couldn't load »).
// On donne donc à React une simple boîte vide, et on remplit son contenu nous-mêmes.
//
// Certains comptes désactivent l'intégration de leurs posts : le lecteur reste vide (2 px de haut).
// Au bout de quelques secondes, on affiche alors une carte « Voir sur Instagram » à la place.

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window { instgrm?: { Embeds: { process: () => void } } }
}

const SCRIPT = "https://www.instagram.com/embed.js";
const DELAI_MS = 7000;

function echapper(texte: string): string {
  return texte.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function ReelSource({ url }: { url: string }) {
  const boite = useRef<HTMLDivElement>(null);
  const [indisponible, setIndisponible] = useState(false);

  useEffect(() => {
    const el = boite.current;
    if (!el) return;
    const lien = echapper(url);
    el.innerHTML =
      `<blockquote class="instagram-media" data-instgrm-permalink="${lien}" data-instgrm-version="14" ` +
      `style="margin:0;min-width:0;width:100%;max-width:100%;border:0;border-radius:12px">` +
      `<a href="${lien}" target="_blank" rel="noreferrer">Voir le post source sur Instagram</a></blockquote>`;

    if (window.instgrm) {
      window.instgrm.Embeds.process();
    } else if (!document.querySelector(`script[src="${SCRIPT}"]`)) {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      document.body.appendChild(s);
    }

    // Le lecteur est-il vraiment apparu ?
    const t = setTimeout(() => {
      const f = el.querySelector("iframe");
      setIndisponible(!f || f.offsetHeight < 60);
    }, DELAI_MS);
    return () => { clearTimeout(t); el.innerHTML = ""; setIndisponible(false); };
  }, [url]);

  return (
    <div className="relative w-full overflow-hidden [&_iframe]:!min-w-0 [&_iframe]:!max-w-full">
      <div ref={boite} className={indisponible ? "hidden" : "w-full"} />
      {indisponible && (
        <a href={url} target="_blank" rel="noreferrer"
          className="flex min-h-40 flex-col items-center justify-center gap-2 bg-plum px-6 py-8 text-center text-cream">
          <span className="font-serif text-[22px] italic leading-tight">Ce compte ne permet pas l&apos;aperçu</span>
          <span className="text-sm text-cream/75">Le post est public : ouvre-le sur Instagram pour le regarder.</span>
          <span className="btn mt-2 !min-h-11 !w-auto !bg-cream !text-plum">Voir sur Instagram ↗</span>
        </a>
      )}
    </div>
  );
}
