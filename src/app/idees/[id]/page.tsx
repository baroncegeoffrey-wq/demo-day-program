"use client";
// E4 À filmer / À photographier (étape 1 sur 2) : l'aide de création d'une idée gardée, et l'ajout des clips.
// Si l'aide n'existe pas encore, on la demande à Gemini. Les clips vont dans le post (brouillon) de l'idée.

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Barre, Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { genererAide, lireAide, lireSource, type Aide } from "@/lib/aides";
import { creerPost, envoyerMedia, lireMedias, lirePost, type Media, type Post } from "@/lib/posts";
import { StoryboardViewer } from "@/components/aides/StoryboardViewer";
import { CompositionViewer } from "@/components/aides/CompositionViewer";

export default function PageAide() {
  return <Protege>{() => <AideIdee />}</Protege>;
}

function AideIdee() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [idee, setIdee] = useState<Idee | null>(null);
  const [aide, setAide] = useState<Aide | null>(null);
  const [post, setPost] = useState<Post | null>(null);
  const [medias, setMedias] = useState<Record<number, Media>>({});
  const [envoi, setEnvoi] = useState<number | null>(null);
  const [etat, setEtat] = useState<"chargement" | "pret" | "generation" | "erreur">("chargement");
  const [erreur, setErreur] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null); // la vidéo d'origine, pour montrer chaque plan en boucle
  const [apercu, setApercu] = useState<string | null>(null); // sa couverture (Reel) ou la photo d'origine

  const charger = useCallback(async () => {
    const sb = supabase();
    const { data, error } = await sb.from("idee").select("*").eq("id", id).maybeSingle();
    if (error || !data) { setErreur(error?.message ?? "Idée introuvable."); setEtat("erreur"); return; }
    const i = data as Idee;
    setIdee(i);
    setAide(lireAide(i));
    lireSource(sb, i.id).then((s) => { setSource(i.format === "reel" ? s.video : null); setApercu(s.image); });
    const p = await lirePost(sb, i.id);
    setPost(p);
    if (p) setMedias(Object.fromEntries((await lireMedias(sb, p.id)).map((m) => [m.ordre, m])));
    setEtat("pret");
  }, [id]);

  useEffect(() => {
    // Chargement asynchrone : les setState arrivent après les requêtes, pas pendant l'effet
    const t = setTimeout(charger, 0);
    return () => clearTimeout(t);
  }, [charger]);

  async function generer(forcer = false) {
    if (!idee) return;
    setEtat("generation"); setErreur(null);
    try { setAide(await genererAide(supabase(), idee.id, forcer)); setEtat("pret"); }
    catch (e) { setErreur(e instanceof Error ? e.message : String(e)); setEtat(aide ? "pret" : "erreur"); }
  }

  async function ajouter(numero: number, fichier: File) {
    if (!idee) return;
    setEnvoi(numero); setErreur(null);
    try {
      const sb = supabase();
      const p = post ?? (await creerPost(sb, idee));
      setPost(p);
      const m = await envoyerMedia(sb, p, numero, fichier);
      setMedias((avant) => ({ ...avant, [numero]: m }));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    } finally {
      setEnvoi(null);
    }
  }

  async function versLePost() {
    if (!idee) return;
    try {
      const p = post ?? (await creerPost(supabase(), idee));
      router.push(`/posts/${p.id}`);
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
  }

  const video = idee ? idee.format === "reel" : true;
  const quand = idee?.jour_prevu
    ? new Date(`${idee.jour_prevu}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })
    : undefined;
  const regenerer = aide && etat === "pret" && (
    <button onClick={() => { if (confirm("Refaire le plan de tournage avec Gemini ? Tes clips déjà ajoutés restent.")) generer(true); }}
      aria-label="Refaire le plan de tournage" title="Refaire le plan de tournage"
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
          <p className="m-0 max-w-72 text-muted">Il repère ce qui fait marcher ce post et l&apos;adapte à ta marque, plan par plan. Compte 10 à 40 secondes.</p>
        </div>
      )}

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

      {idee && !aide && etat !== "generation" && etat !== "chargement" && (
        <div className="flex flex-1 flex-col gap-4">
          <h1 className="text-[26px] leading-tight">{idee.titre}</h1>
          <p className="m-0 text-muted">Ton plan de tournage n&apos;est pas encore prêt.</p>
          <div className="sticky bottom-24 mt-auto">
            <button onClick={() => generer()} className="btn">Préparer mon plan de tournage</button>
          </div>
        </div>
      )}

      {idee && aide?.type === "video" && etat === "pret" && (
        <StoryboardViewer storyboard={aide} urlPost={idee.url_post} source={source} apercu={apercu} medias={medias} envoi={envoi}
          onAjouter={ajouter} onPost={versLePost} quand={quand} />
      )}
      {idee && aide?.type === "photo" && etat === "pret" && (
        <CompositionViewer composition={aide} urlPost={idee.url_post} apercu={apercu} carrousel={idee.format === "carrousel"} medias={medias} envoi={envoi}
          onAjouter={ajouter} onPost={versLePost} />
      )}
    </Ecran>
  );
}
