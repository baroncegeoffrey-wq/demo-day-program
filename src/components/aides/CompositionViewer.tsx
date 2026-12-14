"use client";
// E4 « À photographier » : la composition, image par image (design du prototype V1).

import { useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import { Icone } from "@/components/ui/Icone";
import type { Composition } from "../../../supabase/functions/_shared/aides";

export interface CompositionViewerProps {
  composition: Composition;
  urlPost: string;
  onPhotographier?: (numeroImage: number) => void;
}

export function CompositionViewer({ composition, urlPost, onPhotographier }: CompositionViewerProps) {
  const [i, setI] = useState(0);
  const im = composition.images[i];
  const n = composition.images.length;

  return (
    <>
      <div>
        <p className="eyebrow">Photo{n > 1 ? ` · ${n} images` : ""}</p>
        <h1 className="mt-1 text-[26px] leading-tight">{composition.titre}</h1>
      </div>

      <p className="insight m-0"><b>Pourquoi ça marche :</b> {composition.pourquoi_ca_marche}</p>

      <div className="cadre-reel max-h-[34dvh] overflow-hidden bg-white">
        <ReelSource url={urlPost} />
      </div>

      <section key={i} className="apparait flex flex-col gap-3">
        {n > 1 && <span className="text-xs font-extrabold text-muted">Image {i + 1} sur {n}</span>}
        <div className="grid grid-cols-[minmax(0,.8fr)_minmax(0,1fr)] gap-3">
          <div className="card relative aspect-[4/5] overflow-hidden !p-0 text-plum">
            <Cadre cadrage={im.cadrage} figures={[{ label: im.sujet.slice(0, 18), position: im.position_sujet }]} />
            <span className="absolute bottom-1.5 left-2 text-[11px] font-bold text-muted">Ton cadre</span>
          </div>
          <p className="m-0 font-titre text-[17px] font-medium leading-snug">{im.sujet}</p>
        </div>

        <dl className="card m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[15px]">
          <dt className="font-extrabold text-muted">Lumière</dt><dd className="m-0">{im.lumiere}</dd>
          <dt className="font-extrabold text-muted">Décor</dt><dd className="m-0">{im.decor}</dd>
          <dt className="font-extrabold text-muted">Pose</dt><dd className="m-0">{im.pose}</dd>
          {im.accessoires.length > 0 && (<><dt className="font-extrabold text-muted">Accessoires</dt><dd className="m-0">{im.accessoires.join(", ")}</dd></>)}
          <dt className="font-extrabold text-muted">À éviter</dt><dd className="m-0">{im.a_eviter}</dd>
        </dl>
      </section>

      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex gap-2 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        {n > 1 && <button aria-label="Image précédente" disabled={i === 0} onClick={() => setI(i - 1)}
          className="btn btn-ghost !w-[52px] flex-none !p-0"><Icone nom="gauche" /></button>}
        <button className="btn" onClick={() => onPhotographier?.(im.numero)}>
          <Icone nom="camera" taille={20} /> Prendre la photo
        </button>
        {n > 1 && <button aria-label="Image suivante" disabled={i === n - 1} onClick={() => setI(i + 1)}
          className="btn btn-ghost !w-[52px] flex-none !p-0"><Icone nom="droite" /></button>}
      </div>
    </>
  );
}
