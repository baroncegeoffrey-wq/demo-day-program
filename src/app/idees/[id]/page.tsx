"use client";
// E4 À filmer / À photographier (étape 1 sur 2) : l'aide de création d'une idée gardée, et l'ajout des clips.
// Pour un Reel, dans l'ordre : l'aperçu, la musique, puis le tournage.
// Si l'aide n'existe pas encore, on la demande à Gemini. Les clips vont dans le post (brouillon) de l'idée.

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Barre, Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { genererAide, lireAide, lireSource, type Aide } from "@/lib/aides";
import { creerPost, envoyerMedia, envoyerPhotos, estPostPhoto, lireMedias, lirePost, type Media, type Post } from "@/lib/posts";
import { StoryboardViewer } from "@/components/aides/StoryboardViewer";
import { ApercuStories } from "@/components/aides/ApercuStories";
import { ChoixMusique } from "@/components/reel/ChoixMusique";
import { ChoixSonRapide } from "@/components/reel/ChoixSonRapide";
import { audioChoisi, enregistrerAudio, enregistrerReglages, lireReglages, type Audio, type Son } from "@/lib/montage";
import { aDuSon } from "@/lib/rythme";
import { PlutotUnePhoto } from "@/components/aides/PlutotUnePhoto";
import { preparerPhoto } from "@/lib/photo";
import { allegerVideo } from "@/lib/alleger";
import { CompositionViewer } from "@/components/aides/CompositionViewer";

export default function PageAide() {
  return <Protege>{() => <AideIdee />}</Protege>;
}

function AideIdee() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [idee, setIdee] = useState<Idee | null>(null);
  const [aide, setAide] = useState<Aide | null>(null);
  const [medias, setMedias] = useState<Record<number, Media>>({});
  const [envoi, setEnvoi] = useState<number | null>(null);
  const [allegement, setAllegement] = useState<number | null>(null); // 0 à 1 pendant qu'on allège la vidéo, sinon null
  const [etat, setEtat] = useState<"chargement" | "pret" | "generation" | "erreur">("chargement");
  const [erreur, setErreur] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null); // la vidéo d'origine, pour montrer chaque plan en boucle
  const [apercu, setApercu] = useState<string | null>(null); // sa couverture (Reel) ou la photo d'origine
  // Reel : d'abord l'aperçu (ce qu'elle va faire), puis la musique, puis le storyboard.
  // Un plan déjà ajouté : directement le storyboard. Musique déjà choisie : on ne la redemande pas.
  const [vueReel, setVueReel] = useState<"apercu" | "musique" | "storyboard">("apercu");
  const [audio, setAudio] = useState<Audio | null>(null);
  const [sourceAudible, setSourceAudible] = useState<boolean | null>(null); // null : on vérifie
  const [rechercheSon, setRechercheSon] = useState<string | null>(null);
  const [choixEnCours, setChoixEnCours] = useState(false);
  // Le post brouillon, dans une ref : plusieurs vidéos ajoutées d'un coup ne doivent créer qu'un seul post
  const postRef = useRef<Post | null>(null);

  const charger = useCallback(async () => {
    const sb = supabase();
    const { data, error } = await sb.from("idee").select("*").eq("id", id).maybeSingle();
    if (error || !data) { setErreur(error?.message ?? "Idée introuvable."); setEtat("erreur"); return; }
    const i = data as Idee;
    setIdee(i);
    setAide(lireAide(i));
    lireSource(sb, i.id).then((s) => { 
      setSource(i.format === "reel" ? s.video : null); setApercu(s.image);
      // Instagram retire parfois la musique : on ne propose le son de l'original que s'il s'entend
      if (i.format === "reel" && s.video) aDuSon(s.video).then(setSourceAudible); else setSourceAudible(false);
    }).catch(() => setSourceAudible(false));
    const p = await lirePost(sb, i.id);
    postRef.current = p;
    if (p) {
      setAudio((p.audio as Audio | null) ?? null);
      const liste = await lireMedias(sb, p.id);
      setMedias(Object.fromEntries(liste.map((m) => [m.ordre, m])));
      // Elle a déjà choisi de publier des photos : on reste sur l'aperçu, où elle peut les changer
      if (liste.length && !estPostPhoto(i.format, liste)) setVueReel("storyboard");
    }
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
      const p = postRef.current ?? (await creerPost(sb, idee));
      postRef.current = p;
      // Une photo à publier : remise au format d'Instagram (JPEG, 4:5) et lumière corrigée
      const m = idee.format === "reel" ? await envoyerMedia(sb, p, numero, await allegerVideo(fichier, setAllegement).finally(() => setAllegement(null)))
        : await envoyerMedia(sb, p, numero, await preparerPhoto(fichier), "photo");
      setMedias((avant) => ({ ...avant, [numero]: m }));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    } finally {
      setEnvoi(null);
    }
  }

  // Une idée de Reel, mais elle préfère publier une photo (ou plusieurs, en carrousel)
  async function publierPhotos(fichiers: File[]) {
    if (!idee) return;
    const sb = supabase();
    const pretes: File[] = [];
    for (const f of fichiers) pretes.push(await preparerPhoto(f));
    const p = postRef.current ?? (await creerPost(sb, idee));
    postRef.current = p;
    await envoyerPhotos(sb, p, pretes);
    router.push(`/posts/${p.id}`);
  }

  function versLeTournage() { setVueReel("storyboard"); window.scrollTo(0, 0); }

  // La musique est rangée dans le post (brouillon) : le montage la retrouve tout seul
  async function choisirSon(son: Son | null) {
    if (!idee) return;
    setChoixEnCours(true); setErreur(null);
    try {
      const sb = supabase();
      const p = postRef.current ?? (await creerPost(sb, idee));
      postRef.current = p;
      const m = aide?.type === "video" ? aide.plans[0]?.debut_source?.match(/^(\d+):(\d{1,2})/) : null;
      const a = audioChoisi(son, m ? Number(m[1]) * 60 + Number(m[2]) : 0);
      await enregistrerAudio(sb, p.id, a);
      // Des clips sont déjà là : un Reel déjà monté doit se refaire avec la nouvelle musique
      if (Object.keys(medias).length) await enregistrerReglages(sb, p.id, lireReglages(p.montage).reglages);
      setAudio(a);
      if (vueReel === "musique") versLeTournage();
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
    finally { setChoixEnCours(false); }
  }

  async function versLePost() {
    if (!idee) return;
    try {
      const p = postRef.current ?? (await creerPost(supabase(), idee));
      router.push(`/posts/${p.id}`);
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
  }

  const video = idee ? idee.format === "reel" : true;
  const sonOriginal: Son | null = source && idee && sourceAudible ? {
    id: "original", titre: "Le son de la vidéo d'origine", artiste: idee.compte_source, apercu: source, pochette: null, duree_s: null, type: "original_sound",
  } : null;
  const quand = idee?.jour_prevu
    ? new Date(`${idee.jour_prevu}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })
    : undefined;
  const regenerer = aide && etat === "pret" && (
    <button onClick={() => { if (confirm(video ? "Refaire le plan de tournage ? Tes clips déjà ajoutés restent." : "Refaire les conseils photo ? Tes photos déjà ajoutées restent.")) generer(true); }}
      aria-label={video ? "Refaire le plan de tournage" : "Refaire les conseils photo"} title={video ? "Refaire le plan de tournage" : "Refaire les conseils photo"}
      className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-lagoon">
      <Icone nom="recharger" taille={20} />
    </button>
  );

  return (
    // Le storyboard d'origine a ses boutons au-dessus de la barre du bas : on la garde pour lui
    <Ecran entete={false} barre={video && vueReel === "storyboard"}>
      <Barre retour="/creer" titre={video ? "Ton storyboard" : idee?.format === "carrousel" ? "Ton carrousel" : "Ta photo"} droite={regenerer} />

      {etat === "chargement" && <Chargement />}
      {etat === "generation" && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="grid h-20 w-20 animate-pulse place-items-center rounded-full border-[1.5px] border-lagoon bg-soft text-lagoon">
            <Icone nom="camera" taille={30} />
          </span>
          <h2 className="text-2xl">Program regarde <em>l&apos;original</em></h2>
          <p className="m-0 max-w-72 text-muted">Il repère ce qui fait marcher ce post et l&apos;adapte à ta marque, {video ? "plan par plan" : "image par image"}. Compte 10 à 40 secondes.</p>
        </div>
      )}

      {/* Au storyboard, l'erreur s'affiche près du bouton « Filmer » : en haut de page, on ne la voyait pas */}
      {erreur && !(aide?.type === "video" && etat === "pret" && vueReel === "storyboard") && <p className="insight m-0 !border-plum">{erreur}</p>}

      {idee && !aide && etat !== "generation" && etat !== "chargement" && (
        <div className="flex flex-1 flex-col gap-4">
          <h1 className="text-[26px] leading-tight">{idee.titre}</h1>
          <p className="m-0 text-muted">{video ? "Ton plan de tournage n'est pas encore prêt." : "Tes conseils photo ne sont pas encore prêts."}</p>
          <div className="sticky bottom-6 mt-auto">
            <button onClick={() => generer()} className="btn">{video ? "Préparer mon plan de tournage" : "Préparer mes conseils photo"}</button>
          </div>
        </div>
      )}

      {idee && aide?.type === "video" && etat === "pret" && vueReel === "apercu" && (
        <PlutotUnePhoto surPhotos={publierPhotos} />
      )}
      {idee && aide?.type === "video" && etat === "pret" && vueReel === "apercu" && (
        <ApercuStories storyboard={aide} urlPost={idee.url_post} source={source} apercu={apercu} quand={quand}
          onFilmer={() => { if (audio) versLeTournage(); else { setVueReel("musique"); window.scrollTo(0, 0); } }} musiqueChoisie={!!audio} />
      )}
      {idee && aide?.type === "video" && etat === "pret" && vueReel === "musique" && (
        <ChoixSonRapide avantTournage unePrise={aide.plans.length === 1} occupe={choixEnCours} sonOriginal={sonOriginal}
          verificationEnCours={sourceAudible === null} surChoix={choisirSon}
          autresSons={() => { setRechercheSon(null); setTimeout(() => setRechercheSon(idee.titre.slice(0, 40)), 0); }} />
      )}
      {idee && aide?.type === "video" && etat === "pret" && vueReel !== "apercu" && (
        <ChoixMusique audio={audio} compteSource={idee.compte_source} surChoix={choisirSon} ouvrirAvec={rechercheSon} sonOriginal={sonOriginal} cache={vueReel === "musique"} />
      )}
      {idee && aide?.type === "video" && etat === "pret" && vueReel === "storyboard" && (
        <StoryboardViewer sonChoisi={audio?.id ?? null} storyboard={aide} urlPost={idee.url_post} source={source} sansVideo={sourceAudible !== null && !source} apercu={apercu} medias={medias} envoi={envoi} allegement={allegement} erreur={erreur}
          onAjouter={ajouter} onPost={versLePost} quand={quand} />
      )}
      {idee && aide?.type === "photo" && etat === "pret" && (
        <CompositionViewer composition={aide} urlPost={idee.url_post} apercu={apercu} carrousel={idee.format === "carrousel"} medias={medias} envoi={envoi}
          onAjouter={ajouter} onPost={versLePost} />
      )}
    </Ecran>
  );
}
