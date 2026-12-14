"use client";
// E4 « À filmer » : refaire la vidéo tendance, plan par plan (comme un modèle CapCut).
//
// Un plan à la fois, sans jargon :
//   Plan 2 sur 4 · Le cœur · 3 s                 ← où on en est (pastilles cliquables)
//   [ l'original qui tourne en boucle ]           ← on VOIT ce qu'il faut refaire
//   À toi : « Lève le sac et souris à la caméra » ← une seule phrase
//   Téléphone posé · Cadré à la taille · De face  ← 3 repères simples
//   Le texte « 100 m de fentes » sera ajouté au montage
//   [ Filmer ce plan ]  [ Galerie ]               ← sous le pouce
//
// Quand tous les plans sont là : « Voir mon Reel » ouvre l'étape 2, où le Reel se monte tout seul.

import { useEffect, useRef, useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import type { Plan, Storyboard } from "../../../supabase/functions/_shared/aides";
import type { Media } from "@/lib/posts";

const CADRAGE_COURT: Record<string, string> = {
  tres_large: "Tout le décor", large: "En entier", moyen: "Cadré à la taille",
  serre: "Cadré aux épaules", gros_plan: "Très près", detail: "Un détail",
};
const ANGLE_COURT: Record<string, string> = {
  face: "De face", cote_gauche: "De côté", cote_droit: "De côté", dessus: "Vu du dessus",
  contre_plongee: "Vu d'en bas", plongee: "Vu d'un peu haut", dos: "De dos",
};
const MOUVEMENT_COURT: Record<string, string> = {
  fixe: "Téléphone posé", main: "Téléphone à la main", travelling: "Tu avances en filmant",
  panoramique: "Tu tournes le téléphone", zoom: "Tu te rapproches",
};
const ROLE: Record<string, string> = { accroche: "L'accroche", coeur: "Le cœur", chute: "La chute" };

function roleDe(p: Plan, i: number, n: number): keyof typeof ROLE {
  if (i === 0) return "accroche";
  if (i === n - 1) return "chute";
  return p.role === "accroche" || p.role === "chute" ? "coeur" : (p.role ?? "coeur");
}
const secondes = (mss: string | null) => {
  const m = mss?.match(/^(\d+):(\d{1,2})(?:\.(\d))?$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 10 : 0) : null;
};

// Un extrait de la vidéo d'origine, en boucle, sans son
function ExtraitOriginal({ src, debut, fin }: { src: string; debut: number; fin: number }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const caler = () => { if (el.currentTime < debut - 0.25 || el.currentTime >= fin) el.currentTime = debut; };
    el.addEventListener("loadedmetadata", caler);
    el.addEventListener("timeupdate", caler);
    if (el.readyState >= 1) el.currentTime = debut;
    return () => { el.removeEventListener("loadedmetadata", caler); el.removeEventListener("timeupdate", caler); };
  }, [src, debut, fin]);
  return <video ref={v} src={src} className="absolute inset-0 h-full w-full object-cover" muted playsInline autoPlay preload="auto" />;
}

export interface StoryboardViewerProps {
  storyboard: Storyboard;
  urlPost: string;
  source: string | null;                               // vidéo d'origine (lien temporaire), si on l'a
  medias: Record<number, Media>;
  envoi: number | null;
  onAjouter: (numeroPlan: number, fichier: File) => void;
  onPost: () => void;
  quand?: string;
}

export function StoryboardViewer({ storyboard, urlPost, source, medias, envoi, onAjouter, onPost, quand }: StoryboardViewerProps) {
  const plans = storyboard.plans;
  const premierVide = Math.max(0, plans.findIndex((q) => !medias[q.numero]));
  const [i, setI] = useState(premierVide);
  const [vue, setVue] = useState<"original" | "toi">("original");
  const [recette, setRecette] = useState(false);
  const [original, setOriginal] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const p = plans[i];
  const role = roleDe(p, i, plans.length);
  const ajoutes = plans.filter((q) => medias[q.numero]).length;
  const tout = ajoutes === plans.length;
  const m = medias[p.numero];

  // Où commence le plan dans l'original : le minutage de Gemini, sinon la somme des plans d'avant
  const cumul = plans.slice(0, i).reduce((t, q) => t + q.duree_s, 0);
  const debut = secondes(p.debut_source) ?? cumul;
  const fin = debut + Math.max(1, p.duree_s);

  // Après un ajout : on montre « ton plan », puis on passe tout seul au plan suivant à filmer
  const avant = useRef(ajoutes);
  useEffect(() => {
    if (ajoutes > avant.current) {
      const suivant = plans.findIndex((q) => !medias[q.numero]);
      const t = setTimeout(() => { if (suivant >= 0) { setI(suivant); setVue("original"); } }, 1400);
      avant.current = ajoutes;
      return () => clearTimeout(t);
    }
    avant.current = ajoutes;
  }, [ajoutes, medias, plans]);

  function aller(j: number) { setI(j); setVue(medias[plans[j].numero] ? "toi" : "original"); }

  const montrerToi = vue === "toi" && m?.url;
  const reperes = [MOUVEMENT_COURT[p.mouvement], CADRAGE_COURT[p.cadrage], ANGLE_COURT[p.angle]].filter(Boolean);

  return (
    <>
      <div className="-mt-1 flex flex-col gap-1">
        <p className="eyebrow">{quand ? `Pour ${quand} · ` : ""}Refais la tendance, plan par plan</p>
        <h1 className="text-[24px] leading-tight">{storyboard.titre}</h1>
        <button onClick={() => setRecette(!recette)} className="self-start text-left text-[13px] font-bold text-muted" aria-expanded={recette}>
          {storyboard.concept || storyboard.pourquoi_ca_marche} <span className="text-lagoon">{recette ? "Moins" : "Pourquoi ça marche"}</span>
        </button>
        {recette && (
          <div className="card apparait flex flex-col gap-1.5 !p-3 text-sm text-muted">
            {storyboard.pourquoi_ca_marche && <p className="m-0"><b className="text-plum">Pourquoi ça marche :</b> {storyboard.pourquoi_ca_marche}</p>}
            {storyboard.adaptation && <p className="m-0"><b className="text-plum">Pour ta marque :</b> {storyboard.adaptation}</p>}
            <button onClick={() => setOriginal(true)} className="lien self-start text-sm">Voir le Reel d&apos;origine en entier</button>
          </div>
        )}
      </div>

      {/* Les plans : une pastille par plan, verte quand il est filmé */}
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Plans">
        {plans.map((q, j) => (
          <button key={q.numero} role="tab" aria-selected={j === i} onClick={() => aller(j)} style={{ flex: Math.max(q.duree_s, 1.5) }}
            className={`grid h-9 place-items-center rounded-full text-[13px] font-extrabold transition ${
              medias[q.numero] ? "bg-lagoon text-white" : j === i ? "bg-plum text-cream" : "bg-line text-muted"
            } ${j === i ? "ring-2 ring-plum ring-offset-2 ring-offset-cream" : ""}`}>
            {medias[q.numero] ? "✓" : j + 1}
          </button>
        ))}
      </div>

      <section key={i} className="apparait flex flex-col gap-3">
        <p className="m-0 flex items-center justify-between text-[13px] font-extrabold">
          <span><span className="text-plum">Plan {i + 1} sur {plans.length}</span> <span className="text-muted">· {ROLE[role]} · {p.duree_s} s</span></span>
          {m && (
            <span className="flex rounded-full bg-line p-0.5 text-[12px]">
              <button onClick={() => setVue("original")} className={`rounded-full px-2.5 py-1 ${vue === "original" ? "bg-paper text-plum shadow-sm" : "text-muted"}`}>L&apos;original</button>
              <button onClick={() => setVue("toi")} className={`rounded-full px-2.5 py-1 ${vue === "toi" ? "bg-paper text-plum shadow-sm" : "text-muted"}`}>Ton plan</button>
            </span>
          )}
        </p>

        {/* La consigne, en une phrase, avant l'image */}
        <p className="m-0 font-titre text-[21px] font-medium leading-snug"><span className="text-lagoon">À toi :</span> {p.action}</p>

        {/* Ce qu'il faut refaire : l'extrait de l'original en boucle (ou ton plan) */}
        <div className="relative mx-auto aspect-[9/16] w-[56%] max-w-[230px] overflow-hidden rounded-[22px] bg-plum shadow-[0_18px_36px_-18px_rgba(43,27,61,.6)]">
          {montrerToi ? (
            m!.type === "video"
              ? <video src={m!.url} className="absolute inset-0 h-full w-full object-cover" muted loop playsInline autoPlay />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={m!.url} alt="Ton plan" className="absolute inset-0 h-full w-full object-cover" />
          ) : source ? (
            <ExtraitOriginal src={source} debut={debut} fin={fin} />
          ) : (
            <span className="absolute inset-x-6 bottom-12 top-[30%] text-cream/60"><Cadre cadrage={p.cadrage} figures={p.figures} mouvement={p.mouvement} sombre /></span>
          )}
          <span className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${montrerToi ? "bg-lagoon text-white" : "bg-plum/80 text-cream"}`}>
            {montrerToi ? "✓ Ton plan" : source ? "À refaire" : "Le cadre"}
          </span>
          {envoi === p.numero && <span className="absolute inset-0 grid place-items-center bg-plum/70 text-sm font-extrabold text-cream">Envoi en cours…</span>}
        </div>

        {/* Les repères et le texte du montage */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap justify-center gap-1.5">
            {reperes.map((r) => <span key={r} className="chip !min-h-8 !text-[13px]">{r}</span>)}
          </div>
          {p.texte_ecran && (
            <p className="m-0 text-[13px] text-muted">Le texte <b className="text-plum">« {p.texte_ecran} »</b> sera ajouté tout seul au montage.</p>
          )}
          {p.astuce && <p className="m-0 text-[13px] text-muted"><b className="text-plum">Astuce :</b> {p.astuce}</p>}
        </div>
      </section>

      {/* Sous le pouce */}
      <input ref={camera} type="file" accept="video/*,image/*" capture="environment" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onAjouter(p.numero, f); e.target.value = ""; }} />
      <input ref={galerie} type="file" accept="video/*,image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onAjouter(p.numero, f); e.target.value = ""; }} />
      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        {tout ? (
          <button className="btn" onClick={onPost}>Voir mon Reel monté <Icone nom="fleche" taille={18} /></button>
        ) : (
          <div className="flex gap-2">
            <button className="btn btn-ghost !w-auto flex-none" disabled={envoi !== null} onClick={() => galerie.current?.click()}>Galerie</button>
            <button className="btn" disabled={envoi !== null} onClick={() => camera.current?.click()}>
              <Icone nom="camera" taille={20} /> {envoi !== null ? "Envoi en cours…" : m ? "Refilmer ce plan" : "Filmer ce plan"}
            </button>
          </div>
        )}
        {!tout && ajoutes > 0 && (
          <button onClick={onPost} className="lien self-center py-1 text-sm">Monter avec {ajoutes} plan{ajoutes > 1 ? "s" : ""} sur {plans.length}</button>
        )}
      </div>

      <Feuille ouverte={original} onFermer={() => setOriginal(false)} titre="Le Reel d'origine">
        <div className="cadre-reel overflow-hidden bg-white"><ReelSource url={urlPost} /></div>
        <p className="m-0 text-xs text-muted">On reprend la structure et le rythme, pas les images : tes plans, ta marque.</p>
      </Feuille>
    </>
  );
}
