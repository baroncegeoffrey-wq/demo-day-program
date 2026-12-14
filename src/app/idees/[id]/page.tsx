"use client";
// L'aide de création d'une idée gardée : « Comment filmer » (vidéo) ou « Comment photographier » (photo).
// Si l'aide n'existe pas encore, on la demande à Gemini via la fonction generer-aides.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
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

  if (etat === "chargement") return <Chargement />;
  if (etat === "generation") return <Chargement texte="Gemini regarde le post source et prépare ton plan de tournage... (10 à 40 s)" />;

  return (
    <main className="mx-auto w-full max-w-md">
      <div className="flex items-center justify-between px-4 pt-4 text-sm">
        <Link href="/idees" className="opacity-70">‹ Idées</Link>
        {aide && <button className="opacity-50" onClick={() => generer(true)}>Régénérer</button>}
      </div>
      {erreur && <p className="px-4 pt-3 text-sm text-red-600">{erreur}</p>}
      {idee && !aide && (
        <div className="flex flex-col gap-4 p-6">
          <h1 className="text-2xl font-semibold">{idee.titre}</h1>
          <p className="opacity-70">Le plan de tournage n&apos;est pas encore prêt.</p>
          <button onClick={() => generer()} className="h-14 rounded-2xl bg-black font-medium text-white dark:bg-white dark:text-black">
            Préparer mon plan de tournage
          </button>
        </div>
      )}
      {idee && aide?.type === "video" && <StoryboardViewer storyboard={aide} urlPost={idee.url_post} />}
      {idee && aide?.type === "photo" && <CompositionViewer composition={aide} urlPost={idee.url_post} />}
    </main>
  );
}
