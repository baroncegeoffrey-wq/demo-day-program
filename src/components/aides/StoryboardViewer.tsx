"use client";
// E4 « À filmer » : refaire un Reel tendance, comme un guide pas à pas.
//
//   Étape 0 · « Regarde l'original »   le Reel d'origine en entier, découpé en plans (on voit où chaque plan commence)
//   Étape 1 à n · « Plan 1 sur 3 »     l'extrait du plan en boucle + « Comment le filmer » en 4 gestes numérotés
//                                      + Filmer / Galerie ; une fois ajouté, comparaison « L'original / Ton plan »
//   Dernière étape · « C'est dans la boîte »   récap des plans filmés + « Monter mon Reel »
//
// Plus de schémas dessinés : on montre toujours de vraies images (l'original, ou sa miniature).

import { useEffect, useRef, useState } from "react";
import { Grille } from "./Grille";
import { Icone } from "@/components/ui/Icone";
import type { Effet, Plan, Storyboard } from "../../../supabase/functions/_shared/aides";
import type { Media } from "@/lib/posts";
import { arretsMusique } from "@/lib/rythme";

const CADRAGE: Record<string, string> = {
  tres_large: "de loin : tout le décor doit être dans l'image", large: "en entier, de la tête aux pieds", moyen: "à la taille (de la tête à la ceinture)",
  serre: "aux épaules : le visage remplit l'image", gros_plan: "très près : un visage ou un produit en grand", detail: "un détail en très gros plan (matière, geste, étiquette)",
};
const ANGLE: Record<string, string> = {
  face: "en face, à hauteur des yeux", cote_gauche: "de côté (côté gauche)", cote_droit: "de côté (côté droit)", dessus: "au-dessus, objectif vers le bas",
  contre_plongee: "en bas, objectif vers le haut (ça donne de l'allure)", plongee: "un peu plus haut que toi, incliné vers le bas", dos: "derrière, on te voit de dos",
};
const POSE: Record<string, string> = {
  fixe: "Pose ton téléphone (trépied, pile de livres) : il ne bouge pas", main: "Tiens ton téléphone à la main, ou demande à quelqu'un",
  travelling: "Avance doucement en filmant, téléphone à hauteur de poitrine", panoramique: "Tourne doucement le téléphone de gauche à droite", zoom: "Rapproche-toi lentement du sujet en filmant",
};
const ROLE: Record<string, { nom: string; aide: string }> = {
  accroche: { nom: "L'accroche", aide: "Les 3 premières secondes : c'est là qu'on arrête le pouce." },
  coeur: { nom: "Le cœur", aide: "On montre, on raconte." },
  chute: { nom: "La chute", aide: "La fin qui fait réagir, commenter ou partager." },
};

// Où placer le sujet, avec la grille (les yeux ou le produit sur une ligne, pas au hasard)
const REPERE: Record<string, string> = {
  tres_large: "L'horizon sur une ligne, toi sur une colonne", large: "Ton corps au milieu, tes yeux sur la ligne du haut", moyen: "Tes yeux sur la ligne du haut",
  serre: "Tes yeux sur la ligne du haut", gros_plan: "Le sujet dans la case du milieu", detail: "Le détail dans la case du milieu",
};

const secondes = (mss: string | null) => {
  const m = mss?.match(/^(\d+):(\d{1,2})(?:\.(\d))?$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 10 : 0) : null;
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const roleDe = (i: number, n: number) => (i === 0 ? "accroche" : i === n - 1 ? "chute" : "coeur");

// Où commence et finit chaque plan dans l'original
function bornes(plans: Plan[]) {
  let cumul = 0;
  return plans.map((p) => {
    const debut = secondes(p.debut_source) ?? cumul;
    cumul = debut + p.duree_s;
    return { debut, fin: debut + Math.max(1, p.duree_s) };
  });
}

// La vidéo d'origine : en entier (avec le plan en cours qui s'allume), ou un seul plan en boucle
function Original({ src, image, debut, fin, entier, surTemps }: {
  src: string | null; image: string | null; debut?: number; fin?: number; entier?: boolean; surTemps?: (t: number) => void;
}) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el || entier || debut === undefined || fin === undefined) return;
    const caler = () => { if (el.currentTime < debut - 0.25 || el.currentTime >= fin) el.currentTime = debut; };
    el.addEventListener("loadedmetadata", caler);
    el.addEventListener("timeupdate", caler);
    if (el.readyState >= 1) el.currentTime = debut;
    return () => { el.removeEventListener("loadedmetadata", caler); el.removeEventListener("timeupdate", caler); };
  }, [src, debut, fin, entier]);
  if (src) {
    return <video ref={v} src={src} className="absolute inset-0 h-full w-full object-cover" muted={!entier} controls={entier} loop playsInline autoPlay preload="auto"
      onTimeUpdate={(e) => surTemps?.(e.currentTarget.currentTime)} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  if (image) return <img src={image} alt="Le Reel d'origine" className="absolute inset-0 h-full w-full object-cover" />;
  return <span className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-cream/70">Aperçu indisponible pour ce compte</span>;
}

// Ce que l'app ajoute toute seule au montage : la créatrice voit que ce n'est pas à filmer
const DIRE: Record<Effet["type"], (e: Effet) => string> = {
  zoom: (e) => `zoom sur ${e.sur ? e.sur.charAt(0).toLowerCase() + e.sur.slice(1) : "le sujet"}`,
  arret: (e) => `image figée${e.noir_et_blanc ? " en noir et blanc" : ""}`,
  texte: (e) => `texte « ${e.texte} »`,
};

// Une seule prise : on joue la scène sur la musique de l'original, et l'app recale tout au montage
function JouerSurLeSon({ source, arrets }: { source: string; arrets: { debut_s: number }[] }) {
  const son = useRef<HTMLAudioElement>(null);
  const [joue, setJoue] = useState(false);
  return (
    <div className="card flex flex-col gap-2 !p-3 text-[13px]">
      <p className="m-0 font-extrabold text-plum">♪ Joue la scène sur la musique</p>
      {arrets.length > 0 && <p className="m-0 text-muted">La musique s&apos;arrête puis repart à <b className="text-plum">{arrets.map((a) => mmss(a.debut_s)).join(", ")}</b>. C&apos;est là que la scène doit s&apos;interrompre (le raté, la pause, le regard).</p>}
      <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-muted">
        <li>Lance d&apos;abord l&apos;enregistrement.</li>
        <li>Sur un <b className="text-plum">2e téléphone</b>, ouvre cette page et lance le son, fort.</li>
        <li>Joue sur la musique, jusqu&apos;au bout du son.</li>
      </ol>
      <p className="m-0 text-muted">Au montage, garde « Le son de la vidéo d&apos;origine » : l&apos;app reconnaît la musique dans ta prise et cale tout dessus.</p>
      <audio ref={son} src={source} preload="none" onEnded={() => setJoue(false)} onPause={() => setJoue(false)} onPlay={() => setJoue(true)} />
      <button type="button" className="btn btn-ghost !min-h-11 !text-sm" onClick={() => {
        const a = son.current;
        if (!a) return;
        if (joue) a.pause(); else { a.currentTime = 0; a.play().catch(() => {}); }
      }}>{joue ? "■ Arrêter le son" : "▶ Lancer le son (sur le 2e téléphone)"}</button>
    </div>
  );
}

function AuMontage({ effets }: { effets: Effet[] }) {
  return (
    <div className="card flex flex-col gap-1.5 !p-3 text-[13px]">
      <p className="m-0 font-extrabold text-plum">✦ L&apos;app l&apos;ajoute au montage, rien à filmer en plus</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {effets.map((e, k) => (
          <li key={k} className="flex gap-2"><b className="w-9 flex-none text-lagoon">{mmss(e.debut_s)}</b><span className="text-muted">{DIRE[e.type](e)}</span></li>
        ))}
      </ul>
    </div>
  );
}

export interface StoryboardViewerProps {
  storyboard: Storyboard;
  urlPost: string;
  source: string | null;   // vidéo d'origine (lien temporaire)
  apercu?: string | null;  // miniature de l'original
  sansVideo?: boolean;     // Instagram n'a pas donné la vidéo : il n'y a qu'une image
  medias: Record<number, Media>;
  envoi: number | null;
  allegement?: number | null; // 0 à 1 pendant que la vidéo est allégée avant l'envoi
  erreur?: string | null;     // affichée au-dessus des boutons, toujours visible
  onAjouter: (numeroPlan: number, fichier: File) => void;
  onPost: () => void;
  quand?: string;
  sonChoisi?: string | null; // post.audio.id : « original », un son Instagram, « aucun », ou null (pas encore choisi)
}

export function StoryboardViewer({ storyboard, urlPost, source, apercu = null, sansVideo = false, medias, envoi, allegement = null, erreur = null, onAjouter, onPost, quand, sonChoisi = null }: StoryboardViewerProps) {
  const plans = storyboard.plans;
  const n = plans.length;
  const temps = bornes(plans);
  // Une seule prise sur le son de l'original : elle joue la scène sur la musique
  const surOriginal = n === 1 && !!source && !!plans[0].effets?.length && (sonChoisi === "original" || sonChoisi === null);
  const dejaCommence = plans.some((q) => medias[q.numero]);
  // -1 = regarder l'original ; 0..n-1 = les plans ; n = c'est fini
  const [etape, setEtape] = useState(() => (dejaCommence ? Math.max(0, plans.findIndex((q) => !medias[q.numero])) : -1));
  const [vue, setVue] = useState<"original" | "toi">("original");
  const [grille, setGrille] = useState(true);
  const [t, setT] = useState(0);
  const [arrets, setArrets] = useState<{ debut_s: number }[]>([]);
  useEffect(() => {
    let fini = false;
    if (n === 1 && source) arretsMusique(source).then((a) => { if (!fini) setArrets(a); });
    return () => { fini = true; };
  }, [n, source]);
  const camera = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const ajoutes = plans.filter((q) => medias[q.numero]).length;
  const etapeAffichee = dejaCommence && ajoutes === n && etape === -1 ? n : etape;

  // Après un ajout (ou un plan refilmé) : on montre ton plan 1,5 s, puis plan suivant (ou la fin).
  // On compare les fichiers, pas leur nombre : refilmer un plan ne change pas le nombre.
  const signature = plans.map((q) => medias[q.numero]?.id ?? "").join("|");
  const avant = useRef(signature);
  useEffect(() => {
    if (signature !== avant.current) {
      const suivant = plans.findIndex((q) => !medias[q.numero]);
      const t1 = setTimeout(() => setVue("toi"), 0);
      const t2 = setTimeout(() => { setEtape(suivant >= 0 ? suivant : n); setVue("original"); window.scrollTo(0, 0); }, 1500);
      avant.current = signature;
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
  }, [signature, medias, plans, n]);

  function aller(e: number) { setEtape(e); setVue(e >= 0 && e < n && medias[plans[e].numero] ? "toi" : "original"); }

  const total = n + 2; // regarder + n plans + fin
  const position = etapeAffichee + 2;

  return (
    <>
      {/* En-tête : où on en est, du début à la fin */}
      <div className="-mt-1 flex flex-col gap-1.5">
        <p className="eyebrow">{quand ? `Pour ${quand} · ` : ""}Étape {position} sur {total}</p>
        <h1 className="text-[23px] leading-tight">{storyboard.titre}</h1>
        <div className="flex gap-1" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < position - 1 ? "bg-lagoon" : i === position - 1 ? "bg-plum" : "bg-line"}`} />
          ))}
        </div>
      </div>

      {etapeAffichee === -1 && (
        <section className="apparait flex flex-col gap-3">
          <p className="m-0 font-titre text-[21px] font-medium leading-snug"><span className="text-lagoon">D&apos;abord :</span>{" "}
            {sansVideo ? "va voir l'original sur Instagram, en entier et avec le son." : "regarde l'original en entier, avec le son."}</p>
          {sansVideo && <p className="m-0 text-[14px] text-muted">Instagram ne nous laisse pas montrer cette vidéo ici&nbsp;: on n&apos;a que son image de couverture.</p>}
          {sansVideo && <a href={urlPost} target="_blank" rel="noreferrer" className="btn btn-ghost">▶ Voir la vidéo sur Instagram</a>}
          <div className="relative mx-auto aspect-[9/16] w-[64%] max-w-[250px] overflow-hidden rounded-[22px] bg-plum shadow-[0_18px_36px_-18px_rgba(43,27,61,.6)]">
            <Original src={source} image={apercu} entier surTemps={setT} />
          </div>
          {/* Le découpage : chaque plan s'allume quand il passe */}
          <div className="flex flex-col gap-1.5">
            <p className="m-0 text-[13px] font-extrabold text-muted">{n === 1
              ? "C'est une seule prise : tu filmes d'une traite, du début à la fin, sans couper."
              : `Tu vas le refaire en ${n} plans :`}</p>
            {plans.map((p, i) => {
              const actif = !!source && t >= temps[i].debut && t < temps[i].fin;
              return (
                <div key={p.numero} className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 transition ${actif ? "border-plum bg-plum text-cream" : "border-line bg-paper"}`}>
                  <span className={`grid h-7 w-7 flex-none place-items-center rounded-full text-[13px] font-extrabold ${actif ? "bg-cream text-plum" : "bg-line text-plum"}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{p.titre_court || p.action}</span>
                  <span className={`text-[12px] ${actif ? "text-cream/80" : "text-muted"}`}>{mmss(temps[i].debut)} · {p.duree_s} s</span>
                </div>
              );
            })}
          </div>
          {n === 1 && !!plans[0].effets?.length && <AuMontage effets={plans[0].effets} />}
          <p className="m-0 text-[13px] text-muted"><b className="text-plum">Pourquoi ça marche :</b> {storyboard.pourquoi_ca_marche}</p>
          {storyboard.adaptation && <p className="m-0 text-[13px] text-muted"><b className="text-plum">Pour ta marque :</b> {storyboard.adaptation}</p>}
          {!sansVideo && <a href={urlPost} target="_blank" rel="noreferrer" className="lien self-start text-sm">Ouvrir sur Instagram ↗</a>}
        </section>
      )}

      {etapeAffichee >= 0 && etapeAffichee < n && (() => {
        const i = etapeAffichee, p = plans[i], m = medias[p.numero];
        const role = n === 1 ? { nom: "D'une traite", aide: "Une seule prise, du début à la fin. Laisse tourner, on coupe au montage." } : ROLE[roleDe(i, n)];
        const montrerToi = vue === "toi" && m?.url;
        return (
          <section key={i} className="apparait flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="m-0 text-[13px] font-extrabold"><span className="text-plum">Plan {i + 1} sur {n}</span> <span className="text-muted">· {role.nom} · {p.duree_s} s</span></p>
              {m && (
                <span className="flex rounded-full bg-line p-0.5 text-[12px] font-bold">
                  <button onClick={() => setVue("original")} className={`rounded-full px-2.5 py-1 ${vue === "original" ? "bg-paper text-plum shadow-sm" : "text-muted"}`}>L&apos;original</button>
                  <button onClick={() => setVue("toi")} className={`rounded-full px-2.5 py-1 ${vue === "toi" ? "bg-paper text-plum shadow-sm" : "text-muted"}`}>Ton plan</button>
                </span>
              )}
            </div>
            <p className="m-0 font-titre text-[21px] font-medium leading-snug"><span className="text-lagoon">À toi :</span> {p.action}</p>

            <div className="grid grid-cols-[42%_1fr] gap-3">
              <div className="relative aspect-[9/16] overflow-hidden rounded-[18px] bg-plum">
                {montrerToi
                  ? (m!.type === "video"
                    ? <video src={m!.url} className="absolute inset-0 h-full w-full object-cover" muted loop playsInline autoPlay />
                    // eslint-disable-next-line @next/next/no-img-element
                    : <img src={m!.url} alt="Ton plan" className="absolute inset-0 h-full w-full object-cover" />)
                  : <Original src={source} image={apercu} debut={temps[i].debut} fin={temps[i].fin} />}
                {grille && <Grille />}
                <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${montrerToi ? "bg-lagoon text-white" : "bg-plum/80 text-cream"}`}>
                  {montrerToi ? "✓ Ton plan" : sansVideo ? "Image de couverture" : `Original ${mmss(temps[i].debut)}→${mmss(temps[i].fin)}`}
                </span>
                <button type="button" onClick={() => setGrille(!grille)} aria-pressed={grille}
                  className="absolute bottom-0 right-0 p-2">
                  <span className={`block rounded-full px-2.5 py-1 text-[11px] font-extrabold ${grille ? "bg-cream text-plum" : "bg-plum/80 text-cream"}`}>Grille</span>
                </button>
                {envoi === p.numero && <span className="absolute inset-0 grid place-items-center bg-plum/70 text-xs font-extrabold text-cream">{allegement !== null ? `Préparation ${Math.round(allegement * 100)} %` : "Envoi…"}</span>}
              </div>

              {/* Comment le filmer, en 4 gestes */}
              <ol className="m-0 flex list-none flex-col gap-2 p-0 text-[13.5px] leading-snug">
                {[
                  POSE[p.mouvement] ?? "Pose ton téléphone",
                  `Place-le ${ANGLE[p.angle] ?? "en face"}`,
                  `Cadre ${CADRAGE[p.cadrage] ?? "à la taille"}`,
                  `Lance, fais l'action, et filme ${surOriginal ? p.duree_s + 6 : p.duree_s + 2} s (avec de la marge, on coupe au montage)`,
                ].map((g, k) => (
                  <li key={k} className="flex gap-2">
                    <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-soft text-[11px] font-extrabold text-lagoon">{k + 1}</span>
                    <span>{g}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="card flex flex-col gap-1 !p-3 text-[13px]">
              <p className="m-0"><b className="text-plum">{role.nom} :</b> <span className="text-muted">{role.aide}</span></p>
              {grille && <p className="m-0"><b className="text-plum">Avec la grille :</b> <span className="text-muted">{REPERE[p.cadrage] ?? "Le sujet sur une ligne ou au milieu"}. Active-la aussi dans les réglages de ton appareil photo (« Grille » ou « Quadrillage »).</span></p>}
              <p className="m-0"><b className="text-plum">Lumière :</b> <span className="text-muted">mets-toi face à une fenêtre, jamais dos à elle, et essuie l&apos;objectif.</span></p>
              {p.texte_ecran && <p className="m-0"><b className="text-plum">Texte ajouté au montage :</b> <span className="text-muted">« {p.texte_ecran} »</span></p>}
              {p.astuce && <p className="m-0"><b className="text-plum">Astuce :</b> <span className="text-muted">{p.astuce}</span></p>}
            </div>
            {surOriginal && source && <JouerSurLeSon source={source} arrets={arrets} />}
            {!!p.effets?.length && <AuMontage effets={p.effets} />}
          </section>
        );
      })()}

      {etapeAffichee === n && (
        <section className="apparait flex flex-col gap-3">
          <p className="m-0 font-titre text-[24px] font-medium leading-snug">C&apos;est dans la boîte <span className="text-lagoon">✓</span></p>
          <p className="m-0 text-sm text-muted">Tes {ajoutes} plans sont prêts. L&apos;app coupe, ajoute les textes, les transitions et monte ton Reel toute seule.</p>
          <div className="grid grid-cols-3 gap-2">
            {plans.map((p, i) => {
              const m = medias[p.numero];
              return (
                <button key={p.numero} onClick={() => aller(i)} className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-plum">
                  {m?.url && (m.type === "video"
                    ? <video src={m.url} className="absolute inset-0 h-full w-full object-cover" muted playsInline />
                    // eslint-disable-next-line @next/next/no-img-element
                    : <img src={m.url} alt="" className="absolute inset-0 h-full w-full object-cover" />)}
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-paper px-1.5 text-[11px] font-extrabold text-plum">{i + 1}</span>
                  {!m && <span className="absolute inset-0 grid place-items-center text-[11px] text-cream/70">à filmer</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Navigation, sous le pouce */}
      {/* La caméra : un seul type. Avec « video/*,image/* », Android ignore capture et ouvre la galerie. */}
      <input ref={camera} type="file" accept="video/*" capture="environment" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f && etapeAffichee >= 0 && etapeAffichee < n) onAjouter(plans[etapeAffichee].numero, f); e.target.value = ""; }} />
      <input ref={galerie} type="file" accept="video/*,image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f && etapeAffichee >= 0 && etapeAffichee < n) onAjouter(plans[etapeAffichee].numero, f); e.target.value = ""; }} />
      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        {etapeAffichee === -1 && <button className="btn" onClick={() => aller(0)}>J&apos;ai compris, je filme {n === 1 ? "ma prise" : "le plan 1"} <Icone nom="fleche" taille={18} /></button>}
        {etapeAffichee >= 0 && etapeAffichee < n && (() => {
          const m = medias[plans[etapeAffichee].numero];
          return (
            <>
              {erreur && <p role="alert" className="insight m-0 !border-plum !bg-paper text-sm">{erreur}</p>}
              <div className="flex gap-2">
                <button className="btn btn-ghost !w-auto flex-none" disabled={envoi !== null} onClick={() => galerie.current?.click()}>Galerie</button>
                <button className="btn" disabled={envoi !== null} onClick={() => camera.current?.click()}>
                  <Icone nom="camera" taille={20} /> {allegement !== null ? `Préparation ${Math.round(allegement * 100)} %` : envoi !== null ? "Envoi en cours…" : m ? "Refilmer" : "Filmer ce plan"}
                </button>
              </div>
              <div className="flex items-center justify-between px-1 text-sm">
                <button className="lien" onClick={() => aller(etapeAffichee - 1)}>← {etapeAffichee === 0 ? "L'original" : `Plan ${etapeAffichee}`}</button>
                {m && <button className="lien" onClick={() => aller(etapeAffichee + 1)}>{etapeAffichee === n - 1 ? "Terminer" : `Plan ${etapeAffichee + 2}`} →</button>}
              </div>
            </>
          );
        })()}
        {etapeAffichee === n && (
          <>
            {erreur && <p role="alert" className="insight m-0 !border-plum !bg-paper text-sm">{erreur}</p>}
            <button className="btn" onClick={onPost}>Monter mon Reel <Icone nom="fleche" taille={18} /></button>
            {ajoutes < n && <p className="m-0 text-center text-xs text-muted">Il manque {n - ajoutes} plan{n - ajoutes > 1 ? "s" : ""} : tu peux monter quand même.</p>}
          </>
        )}
      </div>
    </>
  );
}
