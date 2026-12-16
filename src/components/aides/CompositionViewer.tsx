"use client";
// E4 « À photographier » : refaire une photo (ou un carrousel), image par image, guidée par la photo d'origine.
//
//   Pour chaque image : la photo d'origine en grand, en entier (4:5, jamais rognée) ;
//                       dessous, en petit : « Image 1 sur 3 », ce qu'on photographie, cadrage et angle ;
//                       « Prendre la photo » et « Galerie » pour cette image ;
//                       une fois ta photo ajoutée : la bascule « L'original / Ta photo », puis l'image suivante.
//   À la fin : « C'est dans la boîte », les images en miniatures, puis « Préparer mon post ».
//
// Pas de schéma : on montre toujours la vraie photo. Pour un carrousel, Meta ne donne que la 1re photo :
// c'est elle qu'on montre à chaque image.
// Exemple : Léa voit la photo « bague au soleil », lit « Ta bague portée, main posée sur du lin », prend sa photo.

import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import { ReelSource } from "./ReelSource";
import { tailleMedia } from "./Stories";
import type { Composition } from "../../../supabase/functions/_shared/aides";
import type { Media } from "@/lib/posts";

const CADRAGE: Record<string, string> = {
  tres_large: "Très large", large: "En entier", moyen: "À la taille", serre: "Aux épaules", gros_plan: "Gros plan", detail: "Détail",
};
const ANGLE: Record<string, string> = {
  face: "De face", cote_gauche: "De côté", cote_droit: "De côté", dessus: "Du dessus", contre_plongee: "D'en bas", plongee: "D'un peu haut", dos: "De dos",
};
const BOUTON_ROND = "grid h-11 w-11 place-items-center rounded-full bg-cream/95 text-plum shadow-md";

export interface CompositionViewerProps {
  composition: Composition;
  urlPost: string;
  apercu?: string | null;   // la photo d'origine (pour un carrousel : la 1re)
  carrousel?: boolean;
  medias: Record<number, Media>;
  envoi: number | null;
  onAjouter: (numeroImage: number, fichier: File) => Promise<void> | void;
  onPost: () => void;
}

export function CompositionViewer({ composition, urlPost, apercu = null, carrousel = false, medias, envoi, onAjouter, onPost }: CompositionViewerProps) {
  const images = composition.images;
  const n = images.length;
  const ajoutes = images.filter((x) => medias[x.numero]).length;
  // Étape 0 à n-1 : une image ; n : « C'est dans la boîte ». On reprend sur la 1re image encore vide.
  const [etape, setEtape] = useState(() => {
    const vide = images.findIndex((x) => !medias[x.numero]);
    return vide >= 0 ? vide : n;
  });
  const [vue, setVue] = useState<"original" | "toi">("original");
  const [recette, setRecette] = useState(false);
  const [conseils, setConseils] = useState(false);
  const [instagram, setInstagram] = useState(false);
  const appareil = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const ajoutEnCours = useRef<number | null>(null);

  // Après un ajout : on montre ta photo 1,5 s, puis l'image suivante encore vide (ou la fin)
  useEffect(() => {
    const num = ajoutEnCours.current;
    if (num === null || !medias[num] || envoi !== null) return;
    ajoutEnCours.current = null;
    const t1 = setTimeout(() => setVue("toi"), 0);
    const suivante = images.findIndex((x) => !medias[x.numero]);
    const t2 = setTimeout(() => { setEtape(suivante >= 0 ? suivante : n); setVue("original"); }, 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [medias, envoi, images, n]);

  function aller(e: number) { setEtape(e); setVue(e < n && medias[images[e].numero] ? "toi" : "original"); }
  function choisir(f: File | undefined) {
    if (!f || etape >= n) return;
    ajoutEnCours.current = images[etape].numero;
    onAjouter(images[etape].numero, f);
  }

  const im = etape < n ? images[etape] : null;
  const m = im ? medias[im.numero] : undefined;
  const montrerToi = vue === "toi" && !!m?.url;
  const affichee = montrerToi ? m?.url : apercu;

  return (
    <>
      {/* Les images, pour circuler (un carrousel en a plusieurs) */}
      <div className="flex flex-wrap gap-1.5">
        {images.map((x, j) => (
          <button key={x.numero} type="button" onClick={() => aller(j)} className={`chip ${j === etape ? "" : "chip-o"}`}>
            {medias[x.numero] ? "✓ " : ""}Image {j + 1}
          </button>
        ))}
        <button type="button" onClick={() => aller(n)} className={`chip ${etape === n ? "" : "chip-o"}`}>Fin</button>
      </div>

      {im && (
        <section key={etape} className="apparait flex flex-col gap-2">
          <div className="relative mx-auto overflow-hidden rounded-[18px] bg-plum" style={tailleMedia("18rem", 4 / 5)}>
            {affichee
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={affichee} alt={montrerToi ? "Ta photo" : "La photo d'origine"} draggable={false} className="h-full w-full object-contain" />
              : (
                <button type="button" onClick={() => setInstagram(true)} className="grid h-full w-full place-items-center px-6 text-center text-sm text-cream/80">
                  Aperçu indisponible. Touche pour voir l&apos;original sur Instagram.
                </button>
              )}
            {/* La bascule, une fois ta photo ajoutée */}
            {m?.url && (
              <div className="absolute left-3 top-3 flex rounded-full bg-cream/95 p-0.5 text-[12px] font-extrabold shadow-md">
                <button type="button" onClick={() => setVue("original")} className={`rounded-full px-3 py-1.5 ${!montrerToi ? "bg-plum text-cream" : "text-plum"}`}>L&apos;original</button>
                <button type="button" onClick={() => setVue("toi")} className={`rounded-full px-3 py-1.5 ${montrerToi ? "bg-lagoon text-white" : "text-plum"}`}>Ta photo</button>
              </div>
            )}
            <button type="button" onClick={() => setRecette(true)} aria-label="Pourquoi ça marche" className={`absolute right-3 top-3 ${BOUTON_ROND} font-serif text-xl italic`}>i</button>
            {envoi === im.numero && <span className="absolute inset-0 grid place-items-center bg-plum/70 text-sm font-extrabold text-cream">Envoi…</span>}
          </div>

          {/* En petit, sous la photo */}
          <p className="m-0 text-[12px] font-extrabold text-muted">Image {etape + 1} sur {n}{m ? " · ✓ photo ajoutée" : ""}</p>
          <p className="m-0 line-clamp-2 text-[15px] font-bold leading-snug">{im.sujet}</p>
          <div className="flex flex-wrap gap-1.5">
            {[CADRAGE[im.cadrage], ANGLE[im.angle]].filter(Boolean).map((e, k) => <span key={k} className="chip">{e}</span>)}
            <button type="button" onClick={() => setConseils(true)} className="chip chip-o">+ de conseils</button>
          </div>
          {carrousel && n > 1 && <p className="m-0 text-[12px] text-muted">Seule la 1re photo du carrousel est disponible.</p>}
        </section>
      )}

      {etape === n && (
        <section className="apparait flex flex-col gap-3">
          <div>
            <p className="m-0 font-titre text-[24px] font-medium leading-snug">C&apos;est dans la boîte <span className="text-lagoon">✓</span></p>
            <p className="m-0 text-sm text-muted">
              {ajoutes === n ? (n > 1 ? "Tes photos sont prêtes." : "Ta photo est prête.") : `${ajoutes} sur ${n} : touche une image pour la prendre.`}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {images.map((x, j) => {
              const mx = medias[x.numero];
              const src = mx?.url ?? apercu;
              return (
                <button key={x.numero} type="button" onClick={() => aller(j)} aria-label={`Image ${j + 1}`}
                  className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-plum">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {src && <img src={src} alt="" className={`absolute inset-0 h-full w-full object-cover ${mx ? "" : "opacity-50"}`} />}
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-paper px-1.5 text-[11px] font-extrabold text-plum">{j + 1}</span>
                  <span className={`absolute inset-x-1.5 bottom-1.5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-extrabold ${mx ? "bg-lagoon text-white" : "bg-cream/90 text-plum"}`}>
                    {mx ? "✓ Ta photo" : "À prendre"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <input ref={appareil} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; choisir(f); }} />
      <input ref={galerie} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; choisir(f); }} />

      {/* Les boutons, sous le pouce */}
      <div className="sticky bottom-4 z-20 -mx-5 mt-auto flex gap-2 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        {im ? (
          <>
            <button className="btn btn-ghost !w-auto flex-none" disabled={envoi !== null} onClick={() => galerie.current?.click()}>Galerie</button>
            <button className="btn" disabled={envoi !== null} onClick={() => appareil.current?.click()}>
              <Icone nom="camera" taille={20} /> {envoi !== null ? "Envoi en cours…" : m ? "Reprendre la photo" : "Prendre la photo"}
            </button>
          </>
        ) : (
          <button className="btn" disabled={ajoutes < n} onClick={onPost}>Préparer mon post <Icone nom="fleche" taille={18} /></button>
        )}
      </div>

      <Feuille ouverte={recette} onFermer={() => setRecette(false)} titre={composition.titre}>
        <p className="m-0 text-[15px]"><b className="text-plum">Pourquoi ça marche :</b> {composition.pourquoi_ca_marche}</p>
        {composition.retouche && <p className="m-0 text-[15px]"><b className="text-plum">Retouche :</b> {composition.retouche}</p>}
        <p className="m-0 text-xs text-muted">On s&apos;inspire de la composition, pas de l&apos;image : ta photo, ta marque.</p>
        <button type="button" className="lien self-start py-1 text-sm" onClick={() => { setRecette(false); setInstagram(true); }}>Voir l&apos;original sur Instagram</button>
      </Feuille>

      <Feuille ouverte={conseils && !!im} onFermer={() => setConseils(false)} titre={im ? `Image ${etape + 1} : les conseils` : "Les conseils"}>
        {im && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[15px]">
            <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Lumière :</b> {im.lumiere}</span></li>
            <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Décor :</b> {im.decor}</span></li>
            <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Pose :</b> {im.pose}</span></li>
            {im.accessoires.length > 0 && <li className="flex gap-2"><span className="text-lagoon">▸</span> <span><b>Accessoires :</b> {im.accessoires.join(", ")}</span></li>}
            <li className="insight m-0 mt-1"><b>À éviter :</b> {im.a_eviter}</li>
          </ul>
        )}
      </Feuille>

      <Feuille ouverte={instagram} onFermer={() => setInstagram(false)} titre="L'original">
        <div className="overflow-hidden rounded-[14px] bg-white"><ReelSource url={urlPost} /></div>
        <a href={urlPost} target="_blank" rel="noreferrer" className="btn btn-ghost">Ouvrir dans Instagram ↗</a>
      </Feuille>
    </>
  );
}
