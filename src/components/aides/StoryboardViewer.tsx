"use client";
// E4 « À filmer » : le storyboard à trous (design du prototype V1, comme les modèles de Reels d'Instagram et CapCut).
//
// Une carte par plan, dans l'ordre. Chaque carte dit QUOI filmer, et Léa y AJOUTE son clip.
// Quand toutes les cartes sont remplies, « Préparer mon post » ouvre l'étape 2 (légende, date, programmer).
//
//   La recette (le format en une phrase, ce qu'on adapte)   ← pour comprendre avant de filmer
//   La frise : 0-3 s | 3-7 s | ...                          ← où on en est
//   [ carte 1 ] [ carte 2 ] [ carte 3 ]                      ← on glisse d'une carte à l'autre
//   Ce que tu filmes + réglages en clair + astuce
//   [ Filmer le plan 2 ]                                     ← sous le pouce

import { useEffect, useRef, useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import type { Plan, Storyboard } from "../../../supabase/functions/_shared/aides";
import type { Media } from "@/lib/posts";

const CADRAGE: Record<string, string> = {
  tres_large: "Très large", large: "Plan large", moyen: "Plan moyen", serre: "Plan serré", gros_plan: "Gros plan", detail: "Détail",
};
// Les réglages dits simplement
const CADRAGE_CLAIR: Record<string, string> = {
  tres_large: "On voit tout le décor", large: "On vous voit en entier", moyen: "Cadré à la taille",
  serre: "Cadré aux épaules", gros_plan: "Le visage ou le produit remplit l'écran", detail: "Un détail, tout près",
};
const ANGLE_CLAIR: Record<string, string> = {
  face: "Téléphone en face", cote_gauche: "Téléphone sur le côté gauche", cote_droit: "Téléphone sur le côté droit",
  dessus: "Téléphone au-dessus, vers le bas", contre_plongee: "Téléphone en bas, vers le haut", plongee: "Téléphone un peu plus haut", dos: "Filmé de dos",
};
const MOUVEMENT_CLAIR: Record<string, string> = {
  fixe: "Téléphone posé, il ne bouge pas", main: "Téléphone à la main", travelling: "Tu avances avec le téléphone",
  panoramique: "Tu tournes doucement le téléphone", zoom: "Tu te rapproches",
};
const ROLE: Record<string, { label: string; aide: string }> = {
  accroche: { label: "L'accroche", aide: "Les 3 premières secondes : c'est là qu'on arrête le pouce." },
  coeur: { label: "Le cœur", aide: "On déroule l'idée." },
  chute: { label: "La chute", aide: "La fin qui fait réagir : on commente, on partage, on revient." },
};

// Le 1er plan est toujours l'accroche et le dernier la chute, quoi que dise Gemini
function roleDe(p: Plan, i: number, n: number): keyof typeof ROLE {
  if (i === 0) return "accroche";
  if (i === n - 1) return "chute";
  return p.role === "accroche" || p.role === "chute" ? "coeur" : (p.role ?? "coeur");
}
function titreCourt(p: Plan): string {
  return p.titre_court || p.action.split(/\s+/).slice(0, 5).join(" ");
}

export interface StoryboardViewerProps {
  storyboard: Storyboard;
  urlPost: string;
  medias: Record<number, Media>;                       // le clip de chaque plan, par numéro
  envoi: number | null;                                 // numéro du plan en cours d'envoi
  onAjouter: (numeroPlan: number, fichier: File) => void;
  onPost: () => void;                                   // passer à l'étape 2
  quand?: string;                                       // « jeudi 17 », si le jour est choisi
}

export function StoryboardViewer({ storyboard, urlPost, medias, envoi, onAjouter, onPost, quand }: StoryboardViewerProps) {
  const plans = storyboard.plans;
  const [i, setI] = useState(0);
  const [original, setOriginal] = useState(false);
  const [recette, setRecette] = useState(true);
  const piste = useRef<HTMLDivElement>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const p = plans[i];
  const ajoutes = plans.filter((q) => medias[q.numero]).length;
  const tout = ajoutes === plans.length;
  const role = roleDe(p, i, plans.length);

  // Les repères de temps : 0-3 s, 3-7 s...
  const reperes = plans.reduce<{ debut: number; fin: number }[]>((acc, q) => {
    const debut = acc.length ? acc[acc.length - 1].fin : 0;
    return [...acc, { debut, fin: debut + q.duree_s }];
  }, []);

  // La carte au centre de la piste devient le plan courant
  useEffect(() => {
    const el = piste.current;
    if (!el) return;
    const surDefilement = () => {
      const largeur = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 1;
      setI(Math.max(0, Math.min(plans.length - 1, Math.round(el.scrollLeft / (largeur + 12)))));
    };
    el.addEventListener("scroll", surDefilement, { passive: true });
    return () => el.removeEventListener("scroll", surDefilement);
  }, [plans.length]);

  function allerA(j: number) {
    if (j < 0) return;
    const el = piste.current;
    const carte = el?.children[j] as HTMLElement | undefined;
    if (el && carte) el.scrollTo({ left: carte.offsetLeft - (el.offsetWidth - carte.offsetWidth) / 2, behavior: "smooth" });
    setI(j);
  }

  // Après un ajout, on glisse tout seul vers le prochain plan qui n'a pas encore son clip
  const avant = useRef(ajoutes);
  useEffect(() => {
    if (ajoutes > avant.current) {
      const suivant = plans.findIndex((q) => !medias[q.numero]);
      const el = piste.current;
      const carte = el?.children[suivant] as HTMLElement | undefined;
      if (el && carte) el.scrollTo({ left: carte.offsetLeft - (el.offsetWidth - carte.offsetWidth) / 2, behavior: "smooth" });
    }
    avant.current = ajoutes;
  }, [ajoutes, medias, plans]);

  const aSonClip = Boolean(medias[p.numero]);

  return (
    <>
      <p className="m-0 -mt-1 text-[13px] font-bold text-muted"><b className="text-lagoon">Étape 1 sur 2</b> · Filme chaque plan et ajoute-le dans sa carte</p>

      <div>
        <p className="eyebrow">{quand ? `${quand} · ` : ""}Reel · {storyboard.duree_totale_s} s</p>
        <h1 className="mt-1 text-[26px] leading-tight">{storyboard.titre}</h1>
      </div>

      {/* La recette : comprendre le format avant de filmer */}
      <section className="card flex flex-col gap-2 !p-3.5">
        <button onClick={() => setRecette(!recette)} className="flex items-center justify-between text-left" aria-expanded={recette}>
          <span className="eyebrow !text-lagoon">La recette</span>
          <span className="text-xs font-extrabold text-muted">{recette ? "Masquer" : "Voir"}</span>
        </button>
        {recette && (
          <>
            <p className="m-0 font-titre text-[17px] font-medium leading-snug">{storyboard.concept || storyboard.pourquoi_ca_marche}</p>
            {storyboard.concept && storyboard.pourquoi_ca_marche && (
              <p className="m-0 text-sm text-muted"><b className="text-plum">Pourquoi ça marche :</b> {storyboard.pourquoi_ca_marche}</p>
            )}
            {storyboard.adaptation && <p className="m-0 text-sm text-muted"><b className="text-plum">Pour ta marque :</b> {storyboard.adaptation}</p>}
            <button onClick={() => setOriginal(true)} className="lien self-start py-1 text-sm">Voir l&apos;original</button>
          </>
        )}
      </section>

      {/* La frise */}
      <div>
        <div className="flex gap-1">
          {plans.map((q, j) => (
            <button key={j} onClick={() => allerA(j)} style={{ flex: q.duree_s }} aria-label={`Plan ${j + 1}`}
              className={`flex min-h-8 flex-col items-start gap-1 ${j === i ? "text-plum" : "text-muted"}`}>
              <i className={`block h-1.5 w-full rounded-full ${medias[q.numero] ? "bg-lagoon" : "bg-line"} ${j === i ? "ring-2 ring-plum ring-offset-2 ring-offset-cream" : ""}`} />
              <small className="text-[10px] font-extrabold">{reperes[j].debut}-{reperes[j].fin} s</small>
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs font-extrabold">
          <span className="text-muted">{plans.length} plans, dans l&apos;ordre</span>
          <span className="text-lagoon">{ajoutes} sur {plans.length} ajouté{ajoutes > 1 ? "s" : ""}</span>
        </div>
      </div>

      {/* Les cartes des plans : on glisse de l'une à l'autre */}
      <div ref={piste} className="relative -mx-5 flex flex-none snap-x snap-mandatory gap-3 overflow-x-auto px-[calc(50%-100px)] pb-1 [scrollbar-width:none]">
        {plans.map((q, j) => {
          const m = medias[q.numero];
          const r = roleDe(q, j, plans.length);
          return (
            <button key={q.numero} onClick={() => allerA(j)} aria-label={`Plan ${j + 1} : ${titreCourt(q)}`}
              className={`relative aspect-[9/16] w-[200px] flex-none snap-center overflow-hidden rounded-[20px] bg-plum text-left text-cream shadow-[0_18px_30px_-18px_rgba(43,27,61,.65)] transition ${j === i ? "" : "scale-[.94] opacity-60"}`}>
              {m?.url ? (
                m.type === "video"
                  ? <video src={m.url} className="absolute inset-0 h-full w-full object-cover" muted loop playsInline autoPlay />
                  // eslint-disable-next-line @next/next/no-img-element
                  : <img src={m.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-x-6 bottom-14 top-[34%] text-cream/60"><Cadre cadrage={q.cadrage} figures={q.figures} mouvement={q.mouvement} sombre /></span>
              )}
              <span className="absolute inset-0 bg-[linear-gradient(rgba(43,27,61,.55),transparent_22%,transparent_55%,rgba(43,27,61,.92))]" />
              <span className="absolute left-2 right-2 top-2 flex justify-between gap-1">
                <span className="chip chip-sombre !text-[10px]">Plan {j + 1} · {reperes[j].debut}-{reperes[j].fin} s</span>
                {m ? <span className="chip !bg-lagoon !text-[10px] !text-white">✓ Ajouté</span>
                  : <span className="chip chip-sombre !text-[10px]">{ROLE[r].label}</span>}
              </span>
              {q.texte_ecran && (
                <span className="absolute inset-x-3 top-[13%] text-center font-serif text-[20px] italic leading-tight [text-shadow:0_2px_8px_rgba(0,0,0,.6)]">
                  « {q.texte_ecran} »
                </span>
              )}
              <span className="absolute inset-x-3 bottom-3 flex flex-col gap-0.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-cream/75">{CADRAGE[q.cadrage]}</span>
                <b className="font-titre text-[16px] leading-tight">{titreCourt(q)}</b>
              </span>
              {envoi === q.numero && (
                <span className="absolute inset-0 grid place-items-center bg-plum/70 text-sm font-extrabold">Envoi en cours…</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Le plan courant, en clair */}
      <section key={i} className="apparait flex flex-col gap-2.5">
        <p className="m-0 text-xs font-extrabold text-muted">
          <span className="text-lagoon">{ROLE[role].label}</span> · {ROLE[role].aide}
        </p>
        <p className="m-0 font-titre text-[19px] font-medium leading-snug">{p.action}</p>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[15px]">
          <li className="flex gap-2"><span className="text-lagoon">▸</span> {p.duree_s} secondes</li>
          <li className="flex gap-2"><span className="text-lagoon">▸</span> {CADRAGE_CLAIR[p.cadrage]}</li>
          <li className="flex gap-2"><span className="text-lagoon">▸</span> {ANGLE_CLAIR[p.angle]}</li>
          <li className="flex gap-2"><span className="text-lagoon">▸</span> {MOUVEMENT_CLAIR[p.mouvement]}</li>
        </ul>
        {p.astuce && <p className="insight m-0"><b>Astuce :</b> {p.astuce}</p>}
        {p.debut_source && (
          <button onClick={() => setOriginal(true)} className="lien self-start py-1 text-sm">Voir ce plan dans l&apos;original (à {p.debut_source})</button>
        )}
      </section>

      {i === plans.length - 1 && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-extrabold text-lagoon">Comment assembler les plans</summary>
          <ul className="m-0 mt-2 flex flex-col gap-1 pl-4">
            <li>Rythme : {storyboard.montage.rythme}</li>
            <li>Transitions : {storyboard.montage.transitions}</li>
            <li>Musique : {storyboard.montage.musique}</li>
            <li>Sous-titres : {storyboard.montage.sous_titres ? "oui" : "non"}</li>
            {storyboard.materiel.length > 0 && <li>Matériel : {storyboard.materiel.join(", ")}</li>}
          </ul>
        </details>
      )}

      {/* L'action, sous le pouce */}
      <input ref={fichier} type="file" accept="video/*,image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onAjouter(p.numero, f); e.target.value = ""; }} />
      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        {tout ? (
          <button className="btn" onClick={onPost}>Préparer mon post <Icone nom="fleche" taille={18} /></button>
        ) : (
          <div className="flex gap-2">
            {aSonClip && (
              <button className="btn btn-ghost !w-auto flex-none" disabled={envoi !== null} onClick={() => fichier.current?.click()}>Refaire</button>
            )}
            <button className="btn" disabled={envoi !== null}
              onClick={() => (aSonClip ? allerA(plans.findIndex((q) => !medias[q.numero])) : fichier.current?.click())}>
              <Icone nom={aSonClip ? "fleche" : "camera"} taille={20} />
              {envoi !== null ? "Envoi en cours…" : aSonClip ? "Plan suivant à filmer" : `Filmer le plan ${i + 1}`}
            </button>
          </div>
        )}
        {!tout && ajoutes > 0 && (
          <button onClick={onPost} className="lien self-center py-1 text-sm">Passer au post avec {ajoutes} plan{ajoutes > 1 ? "s" : ""}</button>
        )}
      </div>

      <Feuille ouverte={original} onFermer={() => setOriginal(false)} titre="L'original">
        {p.debut_source && <p className="m-0 text-sm text-muted">Le plan {i + 1} commence à <b className="text-plum">{p.debut_source}</b>.</p>}
        <div className="cadre-reel overflow-hidden bg-white"><ReelSource url={urlPost} /></div>
        <p className="m-0 text-xs text-muted">On s&apos;inspire de la structure et du rythme, pas des images : tes clips, ta marque.</p>
      </Feuille>
    </>
  );
}
