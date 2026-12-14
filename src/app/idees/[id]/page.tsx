"use client";
// E4 À filmer / À photographier : l'aide de création d'une idée gardée.
// Si l'aide n'existe pas encore, on la demande à Gemini via la fonction generer-aides.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Barre, Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { genererAide, lireAide, type Aide } from "@/lib/aides";
import { StoryboardViewer } from "@/components/aides/StoryboardViewer";
import { CompositionViewer } from "@/components/aides/CompositionViewer";

export default function PageAide() {
  return <Protege>{() => <AideIdee />}</Protege>;
}

function AideIdee() {
  const { id } = useParams<{ id: string }>();
  const [idee, setIdee] = useState<Idee | null>(null);
  const [aide, setAide] = useState<Aide | null>(null);
  const [etat, setEtat] = useState<"chargement" | "pret" | "generation" | "erreur">("chargement");
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    supabase().from("idee").select("*").eq("id", id).maybeSingle().then(({ data, error }) => {
      if (error || !data) { setErreur(error?.message ?? "Idée introuvable."); setEtat("erreur"); return; }
      setIdee(data as Idee);
      setAide(lireAide(data as Idee));
      setEtat("pret");
    });
  }, [id]);

  async function generer(forcer = false) {
    if (!idee) return;
    setEtat("generation"); setErreur(null);
    try { setAide(await genererAide(supabase(), idee.id, forcer)); setEtat("pret"); }
    catch (e) { setErreur(e instanceof Error ? e.message : String(e)); setEtat("erreur"); }
  }

  const video = idee ? idee.format === "reel" : true;
  const regenerer = aide && etat === "pret" && (
    <button onClick={() => generer(true)} aria-label="Régénérer" title="Régénérer"
      className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-lagoon">
      <Icone nom="recharger" taille={20} />
    </button>
  );

  return (
    <Ecran entete={false}>
      <Barre retour="/creer" titre={video ? "Ton storyboard" : "Ta composition"} droite={regenerer} />

      {etat === "chargement" && <Chargement />}
      {etat === "generation" && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="grid h-20 w-20 animate-pulse place-items-center rounded-full border-[1.5px] border-lagoon bg-soft text-lagoon">
            <Icone nom="camera" taille={30} />
          </span>
          <h2 className="text-2xl">Gemini regarde <em>l&apos;original</em></h2>
          <p className="m-0 max-w-72 text-muted">Il prépare ton plan de tournage, plan par plan. Compte 10 à 40 secondes.</p>
        </div>
      )}

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

      {idee && !aide && etat !== "generation" && (
        <div className="flex flex-1 flex-col gap-4">
          <h1 className="text-[26px] leading-tight">{idee.titre}</h1>
          <p className="m-0 text-muted">Ton plan de tournage n&apos;est pas encore prêt.</p>
          <div className="sticky bottom-24 mt-auto">
            <button onClick={() => generer()} className="btn">Préparer mon plan de tournage</button>
          </div>
        </div>
      )}

      {idee && aide?.type === "video" && etat !== "generation" && <StoryboardViewer storyboard={aide} urlPost={idee.url_post} />}
      {idee && aide?.type === "photo" && etat !== "generation" && <CompositionViewer composition={aide} urlPost={idee.url_post} />}
    </Ecran>
  );
}
