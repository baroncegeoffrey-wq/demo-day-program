"use client";
// E4 « À photographier » (étape 1 sur 2) : la composition, image par image, et l'ajout de ta photo.

import { useRef, useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import type { Composition } from "../../../supabase/functions/_shared/aides";
import type { Media } from "@/lib/posts";

export interface CompositionViewerProps {
  composition: Composition;
  urlPost: string;
  medias: Record<number, Media>;
  envoi: number | null;
  onAjouter: (numeroImage: number, fichier: File) => void;
  onPost: () => void;
}

export function CompositionViewer({ composition, urlPost, medias, envoi, onAjouter, onPost }: CompositionViewerProps) {
  const [i, setI] = useState(0);
  const [original, setOriginal] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);
  const im = composition.images[i];
  const n = composition.images.length;
  const m = medias[im.numero];
  const ajoutes = composition.images.filter((x) => medias[x.numero]).length;

  return (
    <>
      <p className="m-0 -mt-1 text-[13px] font-bold text-muted"><b className="text-lagoon">Étape 1 sur 2</b> · Prends ta photo et ajoute-la</p>
      <div>
        <p className="eyebrow">Photo{n > 1 ? ` · ${n} images` : ""}</p>
        <h1 className="mt-1 text-[26px] leading-tight">{composition.titre}</h1>
      </div>

      <section className="card flex flex-col gap-2 !p-3.5">
        <span className="eyebrow !text-lagoon">La recette</span>
        <p className="m-0 font-titre text-[17px] font-medium leading-snug">{composition.pourquoi_ca_marche}</p>
        <button onClick={() => setOriginal(true)} className="lien self-start py-1 text-sm">Voir l&apos;original</button>
      </section>

      {n > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {composition.images.map((x, j) => (
            <button key={x.numero} onClick={() => setI(j)} className={`chip ${j === i ? "" : "chip-o"}`}>
              {medias[x.numero] ? "✓ " : ""}Image {j + 1}
            </button>
          ))}
        </div>
      )}

      <section key={i} className="apparait flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,.9fr)_minmax(0,1fr)] gap-3">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-plum text-cream">
            {m?.url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={m.url} alt="Ta photo" className="absolute inset-0 h-full w-full object-cover" />
              : <span className="absolute inset-3 text-cream/60"><Cadre cadrage={im.cadrage} figures={[{ label: im.sujet.slice(0, 16), position: im.position_sujet }]} sombre /></span>}
            <span className="chip chip-sombre absolute left-2 top-2 !text-[10px]">{m ? "✓ Ta photo" : "Ton cadre"}</span>
            {envoi === im.numero && <span className="absolute inset-0 grid place-items-center bg-plum/70 text-sm font-extrabold">Envoi…</span>}
          </div>
          <p className="m-0 font-titre text-[18px] font-medium leading-snug">{im.sujet}</p>
        </div>

        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[15px]">
          <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Lumière :</b> {im.lumiere}</span></li>
          <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Décor :</b> {im.decor}</span></li>
          <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Pose :</b> {im.pose}</span></li>
          {im.accessoires.length > 0 && <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Accessoires :</b> {im.accessoires.join(", ")}</span></li>}
        </ul>
        <p className="insight m-0"><b>À éviter :</b> {im.a_eviter}</p>
      </section>

      <input ref={fichier} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onAjouter(im.numero, f); e.target.value = ""; }} />
      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex gap-2 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        {ajoutes === n ? (
          <>
            <button className="btn btn-ghost !w-auto flex-none" onClick={() => fichier.current?.click()}>Refaire</button>
            <button className="btn" onClick={onPost}>Préparer mon post <Icone nom="fleche" taille={18} /></button>
          </>
        ) : (
          <button className="btn" disabled={envoi !== null} onClick={() => fichier.current?.click()}>
            <Icone nom="camera" taille={20} /> {envoi !== null ? "Envoi en cours…" : m ? "Reprendre la photo" : "Prendre la photo"}
          </button>
        )}
      </div>

      <Feuille ouverte={original} onFermer={() => setOriginal(false)} titre="L'original">
        <div className="cadre-reel overflow-hidden bg-white"><ReelSource url={urlPost} /></div>
        <p className="m-0 text-xs text-muted">On s&apos;inspire de la composition, pas de l&apos;image : ta photo, ta marque.</p>
      </Feuille>
    </>
  );
}
