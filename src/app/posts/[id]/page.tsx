"use client";
// E5-E6 Post (étape 2 sur 2) : le Reel monté tout seul à partir des clips de Léa (Remotion), la légende et les 5 hashtags
// (proposés par Gemini, modifiables), la date et l'heure, puis « Programmer ».
//
// Les hashtags sont rangés à la fin de post.description, comme sur Instagram :
//   « Le duel de l'échauffement, vous votez pour qui ?\n\n#sportencouple #tenuesassorties ... »

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Barre, Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { MonteurReel } from "@/components/reel/MonteurReel";
import { RetoucheVoix } from "@/components/reel/RetoucheVoix";
import { ChoixMusique } from "@/components/reel/ChoixMusique";
import { ChoixSonRapide } from "@/components/reel/ChoixSonRapide";
import { enregistrerAudio, enregistrerReglages, lireReglages, retoucher, type Audio, type Son } from "@/lib/montage";
import { appliquerReglages, calerSurTemps, decouperPrise, REGLAGES_DEFAUT, styleDeNiche, type Reglages, type Rythme, type StyleMontage } from "../../../../supabase/functions/_shared/montage";
import { analyserRythme, aDuSon, dureeClip } from "@/lib/rythme";
import type { Effet } from "../../../../supabase/functions/_shared/aides";
import type { PlanReel } from "@/components/reel/ReelComposition";
import { supabase, type Idee } from "@/lib/supabase";
import { lireAide, lireSource, reecrireLegende } from "@/lib/aides";
import { lireMedias, type Media, type Post } from "@/lib/posts";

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
  const [reecriture, setReecriture] = useState<string | null>(null); // consigne en cours
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_DEFAUT);
  const [majMontage, setMajMontage] = useState<string | null>(null);
  const [audio, setAudio] = useState<Audio | null>(null);
  const [retouche, setRetouche] = useState(false);
  const [reponse, setReponse] = useState<string | null>(null);
  const [rechercheSon, setRechercheSon] = useState<string | null>(null);
  const [videoSource, setVideoSource] = useState<string | null>(null); // la vidéo d'origine (pour son son)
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
      const { data: u } = await sb.from("univers_marque").select("niche, territoire").maybeSingle();
      setStyle(styleDeNiche([u?.niche, u?.territoire, c?.activite, (i as Idee | null)?.titre].filter(Boolean).join(" ")));
      const aide = i ? lireAide(i as Idee) : null;
      const { legende: l, tags: t } = decouper(post.description);
      setPost(post); setIdee(i as Idee); setMedias(m);
      setCompte(c?.compte_instagram || (c?.nom_marque ? "@" + c.nom_marque.toLowerCase() : "@toi"));
      setLegende(l || aide?.legende_suggeree || "");
      setTags(t.length ? t : (aide?.hashtags ?? []).slice(0, 5));
      setQuand(versChamp(post.date_publication));
      const r = lireReglages(post.montage);
      setReglages(r.reglages); setMajMontage(r.maj);
      setAudio((post.audio as Audio | null) ?? null);
      if (i) lireSource(sb, (i as Idee).id).then((s) => {
        setVideoSource(s.video);
        if (s.video) aDuSon(s.video).then(setSourceAudible); else setSourceAudible(false);
      }).catch(() => setSourceAudible(false));
    })();
  }, [id]);

  const aide = idee ? lireAide(idee) : null;

  // Le plan de montage : un plan du storyboard = un clip de Léa (ou une photo de 3 s)
  const plansBase: (PlanReel & { effets?: Effet[] })[] = useMemo(() => {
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
  }, [aide, medias]);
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

  const plansReel: PlanReel[] = useMemo(() => {
    const p = appliquerReglages(plansBase, reglages);
    const durees = rythme && p.length ? calerSurTemps(p.map((x) => x.duree_s), rythme) : p.map((x) => x.duree_s);
    return p.flatMap((x, i) => (x.effets?.length
      ? decouperPrise(x, x.src ? dureesClips[x.src] : null, i === 0 ? rythme : null)
      : [{ ...x, duree_s: durees[i] ?? x.duree_s }])) as PlanReel[];
  }, [plansBase, reglages, rythme, dureesClips]);
  const tousFilmes = plansBase.length > 0 && plansBase.every((p) => p.src);
  // Son de l'original choisi mais muet (musique retirée par Instagram) : on redemande un son
  const originalMuet = audio?.id === "original" && sourceAudible === false;
  const sonAChoisir = (!audio || originalMuet) && tousFilmes;
  const attendreMontage = sonAChoisir || !dureesPretes;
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
      const maj = await enregistrerReglages(supabase(), post.id, r.reglages);
      setReglages(r.reglages); setMajMontage(maj); setReponse(r.reponse);
      if (r.musique) setRechercheSon(r.musique);
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
    finally { setRetouche(false); }
  }

  async function choisirSon(son: Son | null) {
    if (!post) return;
    // integre : la musique est mixée dans la vidéo montée (Instagram ne la rajoute pas une 2e fois)
    const a: Audio = son
      ? { ...son, volume_son: 80, volume_video: 40, integre: true, ...(son.id === "original" ? { apercu: null, debut_s: debutOriginal } : {}) }
      : { id: "aucun", titre: "Sans musique", integre: true };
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
    setEnvoi(true); setErreur(null);
    const description = tags.length ? `${legende.trim()}\n\n${tags.join(" ")}` : legende.trim();
    const { data, error } = await supabase().from("post")
      .update({ description, date_publication: new Date(quand).toISOString(), statut: "programme" })
      .eq("id", post.id).select("*").single();
    setEnvoi(false);
    if (error) { setErreur("Impossible de programmer : " + error.message); return; }
    setPost(data as Post); setModifier(false);
  }

  if (erreur && !post) return <Ecran entete={false}><Barre retour="/creer" titre="Ton post" /><p className="insight">{erreur}</p></Ecran>;
  if (!post || !idee) return <Ecran entete={false}><Barre retour="/creer" titre="Ton post" /><Chargement /></Ecran>;

  const date = new Date(post.date_publication);
  const dateTexte = `${date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;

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
        <MonteurReel post={post} plans={plansReel} compte={compte} dernierClip={dernierClip} reglages={reglages} musique={musique} musiqueDebut={musiqueDebut} enAttente={attendreMontage} style={style} />
        <p className="card m-0 whitespace-pre-line text-[15px]">{post.description}</p>
        <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex gap-2 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
          {post.statut === "programme" && <button className="btn btn-ghost !w-auto flex-none" onClick={() => setModifier(true)}>Modifier</button>}
          <Link href="/calendrier" className="btn">Voir ma semaine <Icone nom="fleche" taille={18} /></Link>
        </div>
      </Ecran>
    );
  }

  const manquants = plansReel.filter((p) => !p.src).length;

  return (
    <Ecran entete={false}>
      <Barre retour={`/idees/${idee.id}`} titre="Ton post" />
      <p className="m-0 -mt-1 text-[13px] font-bold text-muted"><b className="text-lagoon">Étape 2 sur 2</b> · Vérifie et programme</p>

      <div>
        <p className="eyebrow">{reelPret ? "Ton Reel est prêt" : "Ton Reel"}</p>
        <h1 className="mt-1 text-[26px] leading-tight">{aide?.titre ?? idee.titre}</h1>
      </div>

      <MonteurReel post={post} plans={plansReel} compte={compte} dernierClip={dernierClip} surPret={surPret}
        reglages={reglages} musique={musique} musiqueDebut={musiqueDebut} enAttente={attendreMontage} style={style} />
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

      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-[15px] font-extrabold">Ta légende <span className="text-[13px] font-semibold text-muted">proposée, à ta façon</span></span>
        <textarea value={legende} onChange={(e) => setLegende(e.target.value)} rows={4} disabled={reecriture !== null}
          className={`champ !min-h-28 resize-y py-3 leading-snug ${reecriture ? "animate-pulse" : ""}`} />
      </label>
      <div className="-mt-2 flex flex-col gap-1.5">
        <span className="text-xs font-extrabold text-muted">✦ Réécrire avec l&apos;IA</span>
        <div className="flex flex-wrap gap-1.5">
          {[["plus_court", "Plus court"], ["plus_drole", "Plus drôle"], ["question", "Avec une question"], ["plus_pro", "Plus pro"]].map(([c, l]) => (
            <button key={c} disabled={reecriture !== null} onClick={() => reecrire(c)}
              className={`chip chip-o !min-h-9 !px-3 !text-[13px] ${reecriture === c ? "!border-lagoon !text-lagoon" : ""}`}>
              {reecriture === c ? "…" : l}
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
        <input type="datetime-local" value={quand} onChange={(e) => setQuand(e.target.value)} className="champ" />
      </label>

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

      {/* Tant que la musique n'est pas choisie, le Reel n'est pas monté : on ne programme pas encore,
          et le bouton du bas ne cache plus la carte des sons */}
      <div className={`${sonAChoisir ? "hidden" : "sticky"} bottom-24 z-20 -mx-5 mt-auto flex flex-col bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5`}>
        <button className="btn" disabled={envoi || !legende.trim() || !quand} onClick={programmer}>
          {envoi ? "Un instant…" : "Programmer mon post"} {!envoi && <Icone nom="coche" taille={18} />}
        </button>
        {post.statut !== "brouillon" && (
          <button onClick={() => setModifier(false)} className="lien self-center py-2 text-sm">Annuler les modifications</button>
        )}
      </div>
    </Ecran>
  );
}
