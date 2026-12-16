"use client";
// Sur une idée de Reel : « Pas envie de filmer ? Publie une photo ».
//
// Exemple : Léa n'a pas le temps de tourner. Elle prend une photo de sa bague (ou en choisit jusqu'à 10 pour un
// carrousel), et retrouve son post prêt à programmer, avec la même légende.

import { useRef, useState } from "react";
import { Feuille } from "@/components/ui/Feuille";
import { Icone } from "@/components/ui/Icone";

const MAX = 10; // la limite d'un carrousel Instagram

export function PlutotUnePhoto({ surPhotos }: { surPhotos: (fichiers: File[]) => Promise<void> }) {
  const [ouvert, setOuvert] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const appareil = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);

  async function choisir(liste: File[]) {
    if (!liste.length) return;
    if (liste.length > MAX) { setErreur(`${MAX} photos au maximum : tu en as choisi ${liste.length}.`); return; }
    setEnvoi(true); setErreur(null);
    try { await surPhotos(liste); }
    catch (e) { setErreur(e instanceof Error ? e.message : String(e)); setEnvoi(false); }
  }

  return (
    <>
      <button type="button" onClick={() => setOuvert(true)} className="chip chip-o self-center gap-1.5">
        <Icone nom="camera" taille={16} /> Publier plutôt une photo
      </button>
      <input ref={appareil} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; choisir(f); }} />
      <input ref={galerie} type="file" accept="image/*" multiple className="hidden"
        onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; choisir(f); }} />
      <Feuille ouverte={ouvert} onFermer={() => { if (!envoi) setOuvert(false); }} titre="Publier une photo">
        <p className="m-0 text-[15px]">Même idée, sans filmer. Une photo, ou plusieurs pour un carrousel ({MAX} au maximum).</p>
        <p className="m-0 text-[13px] text-muted">L&apos;app la recadre au format d&apos;Instagram et corrige la lumière. Garde ton sujet bien au milieu.</p>
        {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}
        <button className="btn btn-ghost" disabled={envoi} onClick={() => galerie.current?.click()}>Choisir dans ma galerie</button>
        <button className="btn" disabled={envoi} onClick={() => appareil.current?.click()}>
          <Icone nom="camera" taille={20} /> {envoi ? "Préparation de ta photo…" : "Prendre une photo"}
        </button>
      </Feuille>
    </>
  );
}
