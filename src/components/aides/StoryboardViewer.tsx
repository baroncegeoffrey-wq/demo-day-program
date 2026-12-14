"use client";
// E4 « À filmer » : le storyboard plan par plan (design du prototype V1).
// En haut, la frise des plans (largeur = durée). Puis le Reel source, ton cadre et la consigne.
// En bas, sous le pouce : plan précédent, « Filmer ce plan », plan suivant.

import { useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import { Icone } from "@/components/ui/Icone";
import type { Storyboard } from "../../../supabase/functions/_shared/aides";

const LIBELLE_CADRAGE: Record<string, string> = {
  tres_large: "Très large", large: "Plan large", moyen: "Plan moyen", serre: "Plan serré", gros_plan: "Gros plan", detail: "Détail",
};
const LIBELLE_ANGLE: Record<string, string> = {
  face: "De face", cote_gauche: "Côté gauche", cote_droit: "Côté droit", dessus: "Vu de dessus",
  contre_plongee: "Vu d'en bas", plongee: "Vu d'en haut", dos: "De dos",
};
const LIBELLE_MOUVEMENT: Record<string, string> = {
  fixe: "Téléphone fixe", main: "À la main", travelling: "Tu avances", panoramique: "Tu pivotes", zoom: "Zoom",
};

export interface StoryboardViewerProps {
  storyboard: Storyboard;
  urlPost: string;                         // lien du post source (idee.url_post)
  onFilmer?: (numeroPlan: number) => void; // ouvrir la caméra ou l'envoi de média pour ce plan
}

export function StoryboardViewer({ storyboard, urlPost, onFilmer }: StoryboardViewerProps) {
  const [i, setI] = useState(0);
  const [voirMontage, setVoirMontage] = useState(false);
  const plans = storyboard.plans;
  const p = plans[i];
  const dernier = i === plans.length - 1;

  // Les repères de temps de chaque plan : 0-3 s, 3-7 s...
  const reperes = plans.reduce<{ debut: number; fin: number }[]>((acc, q) => {
    const debut = acc.length ? acc[acc.length - 1].fin : 0;
    return [...acc, { debut, fin: debut + q.duree_s }];
  }, []);

  return (
    <>
      <div>
        <p className="eyebrow">Reel · {storyboard.duree_totale_s} s · {plans.length} plans</p>
        <h1 className="mt-1 text-[26px] leading-tight">{storyboard.titre}</h1>
      </div>

      {/* La frise des plans */}
      <div className="flex gap-1">
        {plans.map((q, j) => (
          <button key={j} onClick={() => setI(j)} style={{ flex: q.duree_s }} aria-label={`Plan ${j + 1}`}
            className={`flex min-h-8 flex-col items-start gap-1 ${j === i ? "text-plum" : "text-muted"}`}>
            <i className={`block h-1.5 w-full rounded-full ${j < i ? "bg-lagoon" : j === i ? "bg-plum" : "bg-line"}`} />
            <small className="text-[10px] font-extrabold">{reperes[j].debut}-{reperes[j].fin} s</small>
          </button>
        ))}
      </div>

      <section key={i} className="apparait flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs font-extrabold text-muted">
          <span>Plan {i + 1} sur {plans.length}</span>
          {p.debut_source && <span className="chip">Regarde à {p.debut_source} dans l&apos;original</span>}
        </div>

        {/* L'original (même lecteur pour tous les plans : il n'est pas rechargé) */}
        <div className="cadre-reel max-h-[34dvh] overflow-hidden bg-white">
          <ReelSource url={urlPost} />
        </div>

        {/* Ton cadre + les réglages du plan */}
        <div className="grid grid-cols-[minmax(0,.8fr)_minmax(0,1fr)] gap-3">
          <div className="card relative aspect-[9/14] overflow-hidden !p-0 text-plum">
            <Cadre cadrage={p.cadrage} figures={p.figures} mouvement={p.mouvement} />
            <span className="absolute bottom-1.5 left-2 text-[11px] font-bold text-muted">Ton cadre</span>
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {[`${p.duree_s} s`, LIBELLE_CADRAGE[p.cadrage], LIBELLE_ANGLE[p.angle], LIBELLE_MOUVEMENT[p.mouvement]].map((t) => (
                <span key={t} className="chip">{t}</span>
              ))}
            </div>
            <p className="m-0 font-titre text-[17px] font-medium leading-snug">{p.action}</p>
          </div>
        </div>

        {p.texte_ecran && (
          <p className="insight m-0">Texte à l&apos;écran : <em className="kw text-lg">« {p.texte_ecran} »</em></p>
        )}
        {p.astuce && <p className="m-0 text-sm text-muted"><b className="text-plum">Astuce :</b> {p.astuce}</p>}
      </section>

      {dernier && (
        <section className="card flex flex-col gap-2 text-sm">
          <button onClick={() => setVoirMontage(!voirMontage)} className="lien self-start p-0">
            {voirMontage ? "Masquer le montage" : "Voir comment monter"}
          </button>
          {voirMontage && (
            <ul className="m-0 flex flex-col gap-1 pl-4">
              <li>Rythme : {storyboard.montage.rythme}</li>
              <li>Transitions : {storyboard.montage.transitions}</li>
              <li>Musique : {storyboard.montage.musique}</li>
              <li>Sous-titres : {storyboard.montage.sous_titres ? "oui" : "non"}</li>
              <li>Outil : {storyboard.montage.outil}</li>
              {storyboard.materiel.length > 0 && <li>Matériel : {storyboard.materiel.join(", ")}</li>}
            </ul>
          )}
        </section>
      )}

      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex gap-2 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        <button aria-label="Plan précédent" disabled={i === 0} onClick={() => setI(i - 1)}
          className="btn btn-ghost !w-[52px] flex-none !p-0"><Icone nom="gauche" /></button>
        <button className="btn" onClick={() => onFilmer?.(p.numero)}>
          <Icone nom="camera" taille={20} /> Filmer le plan {i + 1}
        </button>
        <button aria-label="Plan suivant" disabled={dernier} onClick={() => setI(i + 1)}
          className="btn btn-ghost !w-[52px] flex-none !p-0"><Icone nom="droite" /></button>
      </div>
    </>
  );
}
