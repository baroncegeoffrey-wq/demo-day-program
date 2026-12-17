"use client";
// E5-E6 Post (étape 2 sur 2) : le Reel monté tout seul à partir des clips de Léa (Remotion), la légende et les 5 hashtags
// (proposés par Gemini, modifiables), la date et l'heure, puis « Programmer ».
// Pour une photo ou un carrousel : pas de montage ni de musique, juste les photos comme sur Instagram.
//
// Les hashtags sont rangés à la fin de post.description, comme sur Instagram :
//   « Le duel de l'échauffement, vous votez pour qui ?\n\n#sportencouple #tenuesassorties ... »

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Barre, Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import { MonteurReel } from "@/components/reel/MonteurReel";
import { RetoucheVoix } from "@/components/reel/RetoucheVoix";
import { ChoixMusique } from "@/components/reel/ChoixMusique";
import { ChoixSonRapide } from "@/components/reel/ChoixSonRapide";
import { audioChoisi, chercherCoupes, cheminReel, enregistrerAudio, enregistrerReglages, lireReglages, retoucher, type Audio, type Son } from "@/lib/montage";
import { passagesEnPlans, type Coupes, type Passage } from "../../../../supabase/functions/_shared/coupes";
import { CoupesPrise } from "@/components/reel/CoupesPrise";
import { appliquerReglages, calerSurTemps, decouperPrise, priseTropCourte, REGLAGES_DEFAUT, styleDeNiche, type Reglages, type Rythme, type StyleMontage } from "../../../../supabase/functions/_shared/montage";
import { analyserRythme, aDuSon, calerSurOriginal, dureeClip } from "@/lib/rythme";
import type { Effet } from "../../../../supabase/functions/_shared/aides";
import type { PlanReel } from "@/components/reel/ReelComposition";
import { supabase, type Idee } from "@/lib/supabase";
import { lireAide, lireSource, reecrireLegende } from "@/lib/aides";
import { estPostPhoto, lireMedias, type Media, type Post } from "@/lib/posts";
import { dateAVenir, prochaineDateAVenir } from "../../../../supabase/functions/_shared/publication";
import { ApercuPhotos } from "@/components/post/ApercuPhotos";

export default function PagePost() {
  return <Protege>{() => <PostEcran />}</Protege>;
}

// Sépare la légende et les hashtags de la fin
function decouper(description: string): { legende: string; tags: string[] } {
  const lignes = description.trimEnd().split("\n");
  const derniere = lignes[lignes.length - 1] ?? "";
  if (/^(#[\p{L}\p{N}_]+\s*)+$/u.test(derniere.trim())) {
    return { legende: lignes.slice(0, -1).join("\n").trim(), tags: derniere.trim().split(/\s+/) };
  }
  return { legende: description.trim(), tags: [] };
}

// datetime-local veut « AAAA-MM-JJTHH:MM » en heure locale
function versChamp(iso: string): string {
  const d = new Date(iso);
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}

function PostEcran() {
  const { id } = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [idee, setIdee] = useState<Idee | null>(null);
  const [medias, setMedias] = useState<Media[]>([]);
  const [compte, setCompte] = useState("@toi");
  const [legende, setLegende] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [nouveauTag, setNouveauTag] = useState("");
  const [quand, setQuand] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [modifier, setModifier] = useState(false);
  const router = useRouter();
  const [aConfirmer, setAConfirmer] = useState<"annuler" | "supprimer" | null>(null); // la feuille de confirmation ouverte
  const [enCours, setEnCours] = useState(false);
  const [reecriture, setReecriture] = useState<string | null>(null); // consigne en cours
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_DEFAUT);
  const [majMontage, setMajMontage] = useState<string | null>(null);
  const [audio, setAudio] = useState<Audio | null>(null);
  const [retouche, setRetouche] = useState(false);
  const [reponse, setReponse] = useState<string | null>(null);
  const [rechercheSon, setRechercheSon] = useState<string | null>(null);
  const [videoSource, setVideoSource] = useState<string | null>(null); // la vidéo d'origine (pour son son)
  const [sourcePrete, setSourcePrete] = useState(false); // on a fini de chercher la vidéo d'origine (trouvée ou non)
  const [rythme, setRythme] = useState<Rythme | null>(null);
  const [sourceAudible, setSourceAudible] = useState<boolean | null>(null); // null : on vérifie
  const [style, setStyle] = useState<StyleMontage>("dynamique");

  useEffect(() => {
    const sb = supabase();
    (async () => {
      const { data: p } = await sb.from("post").select("*").eq("id", id).maybeSingle();
      if (!p) { setErreur("Post introuvable."); return; }
      const post = p as Post;
      const [{ data: i }, m, { data: c }] = await Promise.all([
        sb.from("idee").select("*").eq("id", post.idee_id).maybeSingle(),
        lireMedias(sb, post.id),
        sb.from("creatrice").select("compte_instagram, nom_marque, activite").maybeSingle(),
      ]);
      // Le style de montage suit la niche (bijoux cadeau : émotion ; sport : dynamique...)
      const { data: u } = await sb.from("univers_marque").select("niche, territoire_marque").maybeSingle();
      setStyle(styleDeNiche([u?.niche, u?.territoire_marque, c?.activite, (i as Idee | null)?.titre].filter(Boolean).join(" ")));
      const aide = i ? lireAide(i as Idee) : null;
      const { legende: l, tags: t } = decouper(post.description);
      setPost(post); setIdee(i as Idee); setMedias(m);
      setCompte(c?.compte_instagram || (c?.nom_marque ? "@" + c.nom_marque.toLowerCase() : "@toi"));
      setLegende(l || aide?.legende_suggeree || "");
      setTags(t.length ? t : (aide?.hashtags ?? []).slice(0, 5));
      // Un brouillon ancien a une date passée : on propose la prochaine date à venir, à la même heure
      const prevue = new Date(post.date_publication);
      setQuand(versChamp((post.statut === "publie" ? prevue : prochaineDateAVenir(prevue)).toISOString()));
      const r = lireReglages(post.montage);
      setReglages(r.reglages); setMajMontage(r.maj);
      setAudio((post.audio as Audio | null) ?? null);
      if (i) lireSource(sb, (i as Idee).id).then((s) => {
        setVideoSource(s.video); setSourcePrete(true);
        if (s.video) aDuSon(s.video).then(setSourceAudible); else setSourceAudible(false);
      }).catch(() => { setSourceAudible(false); setSourcePrete(true); });
      else setSourcePrete(true);
    })();
  }, [id]);

  const aide = idee ? lireAide(idee) : null;
  const photo = !!idee && estPostPhoto(idee.format, medias);

  // Le plan de montage : un plan du storyboard = un clip de Léa (ou une photo de 3 s)
  const plansBase: (PlanReel & { effets?: Effet[] })[] = useMemo(() => {
    if (photo) return []; // rien à monter
    if (aide?.type === "video") {
      const n = aide.plans.length;
      return aide.plans.map((p, i) => {
        const m = medias.find((x) => x.ordre === p.numero);
        return {
          src: m?.url ?? null, type: m?.type ?? "video", duree_s: p.duree_s, texte_ecran: p.texte_ecran,
          role: i === 0 ? "accroche" : i === n - 1 ? "chute" : "coeur", effets: p.effets,
        };
      });
    }
    return medias.map((m, i) => ({ src: m.url ?? null, type: m.type, duree_s: 3, texte_ecran: null, role: i === 0 ? "accroche" : "coeur" }));
  }, [aide, medias, photo]);
  // Le son de la vidéo d'origine : les plans reprennent déjà son découpage, donc le montage tombe juste dessus
  const debutOriginal = useMemo(() => {
    const m = aide?.type === "video" ? aide.plans[0]?.debut_source?.match(/^(\d+):(\d{1,2})/) : null;
    return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
  }, [aide]);
  const sonOriginal: Son | null = useMemo(() => videoSource && idee && sourceAudible ? {
    id: "original", titre: "Le son de la vidéo d'origine", artiste: idee.compte_source, apercu: videoSource,
    pochette: null, duree_s: null, type: "original_sound",
  } : null, [videoSource, idee, sourceAudible]);
  // Le lien de la vidéo d'origine expire : on prend toujours le lien frais
  const musique = audio?.id === "aucun" ? null : audio?.id === "original" ? (sourceAudible ? videoSource : null) : audio?.apercu ?? null;
  const musiqueDebut = audio?.id === "original" ? (audio.debut_s ?? debutOriginal) : 0;

  // Une musique Instagram : on trouve son tempo et chaque coupe tombe sur un temps
  useEffect(() => {
    let fini = false;
    const url = audio && audio.id !== "original" && audio.id !== "aucun" ? audio.apercu : null;
    if (!url) { setTimeout(() => setRythme(null), 0); return; }
    analyserRythme(url).then((r) => { if (!fini) setRythme(r); });
    return () => { fini = true; };
  }, [audio]);

  // Une prise unique avec des effets : il faut sa vraie durée pour poser les zooms au bon endroit
  const prises = plansBase.filter((p) => p.src && p.type === "video" && p.effets?.length).map((p) => p.src!).join("\n");
  const [dureesClips, setDureesClips] = useState<Record<string, number | null>>({});
  useEffect(() => {
    for (const src of prises.split("\n").filter(Boolean)) {
      dureeClip(src).then((d) => setDureesClips((x) => (src in x ? x : { ...x, [src]: d })));
    }
  }, [prises]);
  const dureesPretes = prises.split("\n").filter(Boolean).every((s) => s in dureesClips);

  // Avec le son de l'original, la scène a été jouée sur la musique : on retrouve où elle démarre dans la prise
  const surOriginal = audio?.id === "original" && sourceAudible === true && !!videoSource;
  const [calages, setCalages] = useState<Record<string, number | null>>({});
  useEffect(() => {
    if (!surOriginal || !videoSource) return;
    for (const src of prises.split("\n").filter(Boolean)) {
      calerSurOriginal(src, videoSource).then((d) => setCalages((x) => (src in x ? x : { ...x, [src]: d })));
    }
  }, [prises, surOriginal, videoSource]);
  const calagesPrets = !surOriginal || prises.split("\n").filter(Boolean).every((s) => s in calages);
  const musiquePasEntendue = surOriginal && prises.split("\n").filter(Boolean).some((s) => calages[s] === null);

  // Une seule prise (l'original n'a qu'un plan) : Program regarde SA vidéo et coupe à chaque changement d'exercice.
  // L'analyse se fait une fois par vidéo, puis reste dans post.montage.coupes. En échec, on monte comme avant.
  const prise = aide?.type === "video" && aide.plans.length === 1 ? medias.find((m) => m.ordre === aide.plans[0].numero && m.type === "video") : undefined;
  const priseId = prise?.id ?? null, priseUrl = prise?.url ?? null;
  const [dureePrise, setDureePrise] = useState<number | null>(null);
  const [analyseCoupes, setAnalyseCoupes] = useState<"en_cours" | "fait" | "echec">("en_cours");
  const coupes = priseId && reglages.coupes?.clip === priseId ? reglages.coupes.passages : null;
  const coupesFaites = coupes !== null;
  const passages = (coupes?.length ?? 0) > 1 || coupes?.some((c) => !c.garde) ? coupes : null;
  const postId = post?.id ?? null;
  // Tant que le post n'est pas en ligne. Programmé aussi : cet écran remonte le Reel si elle a refilmé.
  const enEdition = !!post && post.statut !== "publie";
  const analyserPrise = useCallback(async (actuels: Reglages) => {
    if (!priseId || !priseUrl || !postId) return;
    setAnalyseCoupes("en_cours");
    try {
      // Certains téléphones n'arrivent pas à lire la durée : on analyse quand même, sans elle
      const d = (await dureeClip(priseUrl)) ?? 0;
      if (d) setDureePrise(d);
      // Moins de 4 s : rien à couper. Sinon Program regarde les deux vidéos : la sienne (les exercices) et l'original (le rythme)
      const trouves = d > 0 && d < 4 ? { passages: [], rythme: [] } : await chercherCoupes(supabase(), priseId, d, videoSource);
      if (!d) setDureePrise(trouves.passages.at(-1)?.fin_s ?? 0);
      const coupes: Coupes = { clip: priseId, passages: trouves.passages, ...(trouves.rythme.length ? { rythme: trouves.rythme } : {}), ...(actuels.coupes?.duree ? { duree: actuels.coupes.duree } : {}) };
      const r = { ...actuels, coupes };
      const maj = await enregistrerReglages(supabase(), postId, r);
      setReglages(r); setMajMontage(maj); setAnalyseCoupes("fait");
    } catch (e) { console.warn("Coupes non trouvées :", e); setDureePrise((x) => x ?? 0); setAnalyseCoupes("echec"); }
  }, [priseId, priseUrl, postId, videoSource]);
  // On attend la vidéo d'origine, mais pas plus de 20 s : sans elle, on coupe quand même
  useEffect(() => { const t = setTimeout(() => setSourcePrete(true), 20_000); return () => clearTimeout(t); }, []);
  const analyseLancee = useRef<string | null>(null);
  useEffect(() => {
    if (!priseId || !priseUrl || !enEdition || (!coupesFaites && !sourcePrete) || analyseLancee.current === priseId) return;
    analyseLancee.current = priseId;
    const t = setTimeout(() => {
      if (coupesFaites) { setAnalyseCoupes("fait"); dureeClip(priseUrl).then(setDureePrise); } else analyserPrise(reglages);
    }, 0);
    return () => { clearTimeout(t); analyseLancee.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priseId, priseUrl, enEdition, sourcePrete]);
  async function validerCoupes(liste: Passage[], duree = reglages.coupes?.duree) {
    if (!post || !priseId) return;
    const r = { ...reglages, coupes: { ...reglages.coupes, clip: priseId, passages: liste, duree } };
    try { const maj = await enregistrerReglages(supabase(), post.id, r); setReglages(r); setMajMontage(maj); setAnalyseCoupes("fait"); }
    catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
  }

  // Prise bien plus courte que l'original : on a resserré les coupes, on le dit
  const priseCourte = !passages && surOriginal && plansBase.some((p) => p.src && p.effets?.length && priseTropCourte({ ...p, debut_s: calages[p.src] || 0 }, dureesClips[p.src]));

  const plansReel: PlanReel[] = useMemo(() => {
    const p = appliquerReglages(plansBase, reglages);
    if (passages && p.length === 1) return passagesEnPlans(p[0], passages, rythme ? (d) => calerSurTemps(d, rythme) : undefined,
      // Une durée demandée à la voix passe devant le rythme de l'original
      { duree: reglages.coupes?.duree, rythme: reglages.plans.some((x) => x.duree_s) ? undefined : reglages.coupes?.rythme }) as PlanReel[];
    const durees = rythme && p.length ? calerSurTemps(p.map((x) => x.duree_s), rythme) : p.map((x) => x.duree_s);
    return p.flatMap((x, i) => (x.effets?.length
      ? decouperPrise(surOriginal ? { ...x, debut_s: (x.src && calages[x.src]) || 0 } : x, x.src ? dureesClips[x.src] : null, i === 0 ? rythme : null, surOriginal)
      : [{ ...x, duree_s: durees[i] ?? x.duree_s }])) as PlanReel[];
  }, [plansBase, reglages, rythme, dureesClips, calages, surOriginal, passages]);
  const tousFilmes = plansBase.length > 0 && plansBase.every((p) => p.src);
  // Son de l'original choisi mais muet (musique retirée par Instagram) : on redemande un son
  const originalMuet = audio?.id === "original" && sourceAudible === false;
  const datePrevueOk = quand ? dateAVenir(new Date(quand)) : false;
  const sonAChoisir = (!audio || originalMuet) && tousFilmes;
  const attendreMontage = sonAChoisir || !dureesPretes || !calagesPrets || (!!prise && enEdition && analyseCoupes === "en_cours");
  const dernierClip = [majMontage, ...medias.map((m) => m.created_at ?? null)].reduce<string | null>((d, x) => (x && (!d || x > d) ? x : d), null);

  // « Texte plus gros, enlève le ralenti » : Gemini change les réglages, on les enregistre, le Reel se remonte
  async function demanderRetouche(consigne: string) {
    if (!post || !idee) return;
    setRetouche(true); setErreur(null); setReponse(null);
    try {
      const etapes = aide?.type === "video" ? aide.plans : [];
      const plansPourGemini = plansBase.map((p, i) => {
        const q = reglages.plans.find((x) => x.numero === i + 1);
        return {
          numero: i + 1, action: etapes[i]?.action ?? "Photo", texte_ecran: q?.texte_ecran !== undefined ? q.texte_ecran : p.texte_ecran,
          duree_s: q?.duree_s ?? p.duree_s, vitesse: q?.vitesse ?? p.vitesse,
        };
      });
      const r = await retoucher(supabase(), idee.id, consigne, reglages, plansPourGemini, audio?.titre ?? null);
      const nouveaux = { ...r.reglages, coupes: reglages.coupes }; // la retouche ne connaît pas les coupes : on les garde
      const maj = await enregistrerReglages(supabase(), post.id, nouveaux);
      setReglages(nouveaux); setMajMontage(maj); setReponse(r.reponse);
      if (r.musique) setRechercheSon(r.musique);
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
    finally { setRetouche(false); }
  }

  async function choisirSon(son: Son | null) {
    if (!post) return;
    const a: Audio = audioChoisi(son, debutOriginal);
    try {
      await enregistrerAudio(supabase(), post.id, a);
      const maj = await enregistrerReglages(supabase(), post.id, reglages); // le Reel se remonte avec le nouveau son
      setAudio(a); setMajMontage(maj); setRechercheSon(null);
    }
    catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
  }
  const [reelPret, setReelPret] = useState(false);
  const surPret = useCallback((p: boolean) => setReelPret(p), []);

  function ajouterTag() {
    const t = nouveauTag.trim().replace(/^#?/, "#").replace(/\s+/g, "").toLowerCase();
    if (t.length > 1 && !tags.includes(t) && tags.length < 5) setTags([...tags, t]);
    setNouveauTag("");
  }

  async function reecrire(consigne: string) {
    if (!idee) return;
    setReecriture(consigne); setErreur(null);
    try {
      const r = await reecrireLegende(supabase(), idee.id, consigne, legende);
      setLegende(r.legende);
      if (r.hashtags.length) setTags(r.hashtags.slice(0, 5));
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
    finally { setReecriture(null); }
  }

  async function programmer() {
    if (!post) return;
    // Une date passée ferait partir le post dans les 5 minutes : on refuse
    if (!dateAVenir(new Date(quand))) { setErreur("Cette date est passée. Choisis une date à venir."); return; }
    setEnvoi(true); setErreur(null);
    // Des photos à la place d'un Reel déjà monté : on retire l'ancien Reel, sinon c'est lui qui partirait
    if (photo) {
      const { error: eReel } = await supabase().storage.from("medias").remove([cheminReel(post)]);
      if (eReel) { setEnvoi(false); setErreur("Impossible de préparer tes photos : " + eReel.message); return; }
    }
    const description = tags.length ? `${legende.trim()}\n\n${tags.join(" ")}` : legende.trim();
    const { data, error } = await supabase().from("post")
      .update({ description, date_publication: new Date(quand).toISOString(), statut: "programme" })
      .eq("id", post.id).select("*").single();
    setEnvoi(false);
    if (error) { setErreur("Impossible de programmer : " + error.message); return; }
    setPost(data as Post); setModifier(false);
  }

  if (erreur && !post) return <Ecran entete={false}><Barre retour="/creer" titre="Ton post" /><p className="insight">{erreur}</p></Ecran>;
  // « Annuler la programmation » : le post redevient un brouillon. Légende, date, montage et vidéos restent.
  // publier-posts (passage automatique) ne prend que les posts « programme » : il ne partira pas.
  async function annulerProgrammation() {
    if (!post) return;
    setEnCours(true); setErreur(null);
    const { data, error } = await supabase().from("post").update({ statut: "brouillon" }).eq("id", post.id).eq("statut", "programme").select("*").maybeSingle();
    setEnCours(false); setAConfirmer(null);
    if (error || !data) { setErreur("Impossible d'annuler la programmation" + (error ? " : " + error.message : " : il est peut-être déjà parti.")); return; }
    setPost(data as Post); setModifier(false);
  }

  // « Supprimer ce post » (jamais un post publié) : ses fichiers (plans filmés et Reel monté, tous dans
  // creatrice/post/), puis le post. Ses lignes media, rappel et statistique partent avec lui (on delete cascade).
  // L'idée reste gardée, avec son jour : elle redevient « À filmer ».
  async function supprimerPost() {
    if (!post || post.statut === "publie") return;
    setEnCours(true); setErreur(null);
    const sb = supabase();
    const dossier = `${post.creatrice_id}/${post.id}`;
    let fichiersRestes = false;
    const { data: fichiers, error: eListe } = await sb.storage.from("medias").list(dossier, { limit: 1000 });
    if (eListe) fichiersRestes = true;
    else if (fichiers?.length) {
      const { error: eSuppr } = await sb.storage.from("medias").remove(fichiers.map((f) => `${dossier}/${f.name}`));
      if (eSuppr) fichiersRestes = true;
    }
    const { error } = await sb.from("post").delete().eq("id", post.id).neq("statut", "publie");
    setEnCours(false); setAConfirmer(null);
    if (error) { setErreur("Impossible de supprimer ce post : " + error.message); return; }
    if (fichiersRestes) console.warn("Post supprimé, mais ses fichiers n'ont pas pu être effacés du stockage :", dossier);
    router.replace("/creer");
  }

  if (!post || !idee) return <Ecran entete={false}><Barre retour="/creer" titre="Ton post" /><Chargement /></Ecran>;

  const date = new Date(post.date_publication);
  const dateTexte = `${date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;

  // La feuille de confirmation, partagée par les deux vues
  const confirmation = (
    <Feuille ouverte={aConfirmer !== null} onFermer={() => { if (!enCours) setAConfirmer(null); }}
      titre={aConfirmer === "annuler" ? "Annuler la programmation ?" : "Supprimer ce post ?"}>
      {aConfirmer === "annuler" ? (
        <>
          <p className="m-0 text-[15px]">Ton post ne partira pas {dateTexte}. Il redevient un brouillon, {photo ? "tes photos" : "tes vidéos"} sont gardées.</p>
          <button className="btn" disabled={enCours} onClick={annulerProgrammation}>{enCours ? "Un instant…" : "Oui, annuler la programmation"}</button>
        </>
      ) : (
        <>
          <p className="m-0 text-[15px]">Supprimer ce post et ses {photo ? "photos" : "vidéos"} ? C&apos;est définitif.</p>
          <p className="m-0 text-[13px] text-muted">Ton idée reste dans ta semaine : tu pourras la refaire, ou la retirer depuis l&apos;écran Idées.</p>
          <button className="btn !bg-[#B3261E]" disabled={enCours} onClick={supprimerPost}>{enCours ? "Un instant…" : "Oui, supprimer"}</button>
        </>
      )}
      <button className="btn btn-ghost" disabled={enCours} onClick={() => setAConfirmer(null)}>Garder mon post</button>
    </Feuille>
  );

  // Le post est programmé (ou publié) : on montre la confirmation
  if (post.statut !== "brouillon" && !modifier) {
    return (
      <Ecran entete={false}>
        <Barre retour="/creer" titre="Ton post" />
        <div className="flex flex-col items-center gap-2 pt-2 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-lagoon text-white"><Icone nom="coche" taille={30} /></span>
          <h1 className="text-[30px] leading-tight">C&apos;est <em>{post.statut === "publie" ? "en ligne" : "programmé"}</em></h1>
          <p className="m-0 text-muted">{post.statut === "publie" ? "Publié" : "Il partira tout seul"} <b className="text-plum">{dateTexte}</b>.</p>
        </div>
        {photo ? <ApercuPhotos medias={medias} compte={compte} /> : (
          <MonteurReel post={post} plans={plansReel} compte={compte} dernierClip={dernierClip} reglages={reglages} musique={musique} musiqueDebut={musiqueDebut} enAttente={attendreMontage} style={style} />
        )}
        <p className="card m-0 whitespace-pre-line text-[15px]">{post.description}</p>
        {post.statut === "publie" && (
          <p className="insight m-0 text-[14px]">Ce post est déjà en ligne sur Instagram : pour le supprimer, fais-le depuis Instagram.</p>
        )}
        {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}
        {post.statut === "programme" && (
          <button type="button" onClick={() => setAConfirmer("supprimer")} className="self-center py-2 text-[13px] font-bold text-[#B3261E]">Supprimer ce post</button>
        )}
        <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
          <div className="flex gap-2">
            {post.statut === "programme" && <button className="btn btn-ghost !w-auto flex-none" onClick={() => setModifier(true)}>Modifier</button>}
            <Link href="/calendrier" className="btn">Voir ma semaine <Icone nom="fleche" taille={18} /></Link>
          </div>
          {post.statut === "programme" && (
            <button type="button" onClick={() => setAConfirmer("annuler")} className="lien self-start py-2 text-sm">Annuler la programmation</button>
          )}
        </div>
        {confirmation}
      </Ecran>
    );
  }

  const manquants = plansReel.filter((p) => !p.src).length;

  return (
    <Ecran entete={false}>
      <Barre retour={`/idees/${idee.id}`} titre="Ton post" />
      <p className="m-0 -mt-1 text-[13px] font-bold text-muted"><b className="text-lagoon">Étape 2 sur 2</b> · Vérifie et programme</p>

      <div>
        <p className="eyebrow">{photo ? (medias.length > 1 ? "Ton carrousel" : "Ta photo") : reelPret ? "Ton Reel est prêt" : "Ton Reel"}</p>
        <h1 className="mt-1 text-[26px] leading-tight">{aide?.titre ?? idee.titre}</h1>
      </div>

      {photo ? (
        <>
          <ApercuPhotos medias={medias} compte={compte} legende={legende} />
          <Link href={`/idees/${idee.id}`} className="btn btn-ghost"><Icone nom="camera" taille={18} /> {medias.length ? (medias.length > 1 ? "Changer mes photos" : "Changer ma photo") : "Prendre ma photo"}</Link>
        </>
      ) : (<>
      <MonteurReel post={post} plans={plansReel} compte={compte} dernierClip={dernierClip} surPret={surPret}
        reglages={reglages} musique={musique} musiqueDebut={musiqueDebut} enAttente={attendreMontage} style={style} />
      {prise?.url && enEdition && (analyseCoupes === "en_cours" || dureePrise !== null) && (
        <CoupesPrise src={prise.url} duree={dureePrise ?? 0} passages={coupes ?? []} analyse={analyseCoupes} occupe={retouche}
          dureeOriginal={plansBase[0]?.duree_s ?? 0} dureeReel={reglages.coupes?.duree ?? "original"}
          surAnalyser={() => analyserPrise(reglages)} surValider={validerCoupes} surDuree={(d) => validerCoupes(coupes ?? [], d)} />
      )}
      {priseCourte && (
        <p className="insight m-0 text-[13px]"><b>Ta vidéo est bien plus courte que l&apos;original.</b> On a resserré les coupes pour qu&apos;elles rentrent toutes. Pour un montage calé sur la musique, filme la scène en entier.</p>
      )}
      {musiquePasEntendue && !priseCourte && !passages && (
        <p className="insight m-0 text-[13px]"><b>On n&apos;entend pas la musique dans ta prise.</b> Les zooms et l&apos;arrêt sur image peuvent tomber à côté. Refilme en lançant le son fort sur un 2e téléphone, ou choisis un autre son.</p>
      )}
      {sonAChoisir && (
        <ChoixSonRapide sonOriginal={sonOriginal} verificationEnCours={sourceAudible === null && !!videoSource}
          surChoix={choisirSon} autresSons={() => setRechercheSon(`${idee.titre} `.slice(0, 40))} />
      )}
      <ChoixMusique audio={audio?.id === "aucun" ? null : audio} compteSource={idee.compte_source} surChoix={choisirSon} ouvrirAvec={rechercheSon} sonOriginal={sonOriginal} cache={sonAChoisir} />
      <RetoucheVoix surDemande={demanderRetouche} occupe={retouche} reponse={reponse} />
      {manquants > 0 && (
        <p className="insight m-0">Il manque {manquants} plan{manquants > 1 ? "s" : ""}. Tu peux programmer quand même, ou{" "}
          <Link href={`/idees/${idee.id}`} className="lien">les filmer</Link>.</p>
      )}
      </>)}

      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-[15px] font-extrabold">Ta légende <span className="text-[13px] font-semibold text-muted">proposée, à ta façon</span></span>
        <span className="relative block">
          <textarea value={legende} onChange={(e) => setLegende(e.target.value)} rows={4} disabled={reecriture !== null}
            className="champ !min-h-28 w-full resize-y py-3 leading-snug" />
          {reecriture !== null && (
            <span role="status" className="absolute inset-0 flex items-center justify-center gap-3 rounded-2xl bg-paper/90 text-[15px] font-extrabold text-lagoon">
              <span aria-hidden className="h-6 w-6 animate-spin rounded-full border-[3px] border-line border-t-lagoon" />
              L&apos;IA réécrit ta légende…
            </span>
          )}
        </span>
      </label>
      <div className="-mt-2 flex flex-col gap-1.5">
        <span className="text-xs font-extrabold text-muted">✦ Réécrire avec l&apos;IA</span>
        <div className="flex flex-wrap gap-1.5">
          {[["plus_court", "Plus court"], ["plus_drole", "Plus drôle"], ["question", "Avec une question"], ["plus_pro", "Plus pro"]].map(([c, l]) => (
            <button key={c} disabled={reecriture !== null} onClick={() => reecrire(c)}
              className={`chip chip-o !min-h-9 !px-3 !text-[13px] ${reecriture === c ? "!border-lagoon !text-lagoon" : ""}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="flex justify-between text-[15px] font-extrabold">Tes hashtags <span className="text-[13px] font-semibold text-muted">{tags.length} sur 5</span></span>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <button key={t} onClick={() => setTags(tags.filter((x) => x !== t))} className="chip gap-1" aria-label={`Retirer ${t}`}>
              {t} <span aria-hidden>×</span>
            </button>
          ))}
        </div>
        {tags.length < 5 && (
          <div className="flex gap-2">
            <input className="champ" placeholder="#unautre" value={nouveauTag} onChange={(e) => setNouveauTag(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouterTag(); } }} />
            <button className="btn btn-ghost !w-auto" onClick={ajouterTag}>Ajouter</button>
          </div>
        )}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-extrabold">Quand le publier</span>
        <input type="datetime-local" value={quand} min={versChamp(new Date().toISOString())}
          onChange={(e) => { setQuand(e.target.value); setErreur(null); }} className="champ" />
        {quand && !datePrevueOk && <span className="text-[13px] font-bold text-[#B3261E]">Cette date est passée. Choisis une date à venir.</span>}
      </label>

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

      <button type="button" onClick={() => setAConfirmer("supprimer")} className="self-center py-2 text-[13px] font-bold text-[#B3261E]">Supprimer ce post</button>

      {/* Tant que la musique n'est pas choisie, le Reel n'est pas monté : on ne programme pas encore,
          et le bouton du bas ne cache plus la carte des sons */}
      <div className={`${sonAChoisir ? "hidden" : "sticky"} bottom-24 z-20 -mx-5 mt-auto flex flex-col bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5`}>
        <button className="btn" disabled={envoi || !legende.trim() || !quand || !datePrevueOk || (photo && !medias.length)} onClick={programmer}>
          {envoi ? "Un instant…" : "Programmer mon post"} {!envoi && <Icone nom="coche" taille={18} />}
        </button>
        {post.statut !== "brouillon" && (
          <button onClick={() => setModifier(false)} className="lien self-center py-2 text-sm">Annuler les modifications</button>
        )}
      </div>
      {confirmation}
    </Ecran>
  );
}
