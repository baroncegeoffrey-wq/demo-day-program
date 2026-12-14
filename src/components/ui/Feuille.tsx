"use client";
// Un panneau qui monte du bas de l'écran (pour l'original Instagram, des détails...). Se ferme en touchant le fond.

import { useEffect, type ReactNode } from "react";
import { Icone } from "./Icone";

export function Feuille({ ouverte, onFermer, titre, children }: { ouverte: boolean; onFermer: () => void; titre: string; children: ReactNode }) {
  useEffect(() => {
    if (!ouverte) return;
    const echap = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", echap);
    return () => document.removeEventListener("keydown", echap);
  }, [ouverte, onFermer]);

  if (!ouverte) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-plum/50" onClick={onFermer} role="dialog" aria-modal aria-label={titre}>
      <div className="apparait flex max-h-[88dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-[24px] bg-cream px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3"
        onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto h-1.5 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between">
          <h2 className="text-lg">{titre}</h2>
          <button onClick={onFermer} aria-label="Fermer" className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper">
            <Icone nom="croix" taille={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
