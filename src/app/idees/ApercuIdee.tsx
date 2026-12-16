"use client";
// L'aperçu d'une idée, façon Reels.
//
//   Sur la carte : la COUVERTURE du post d'origine en entier (9:16 pour un Reel, 4:5 pour une photo),
//   sans lecteur Instagram dessus. Un toucher ouvre le Reel en plein écran, avec le son.
//
// On lit le vrai fichier, comme le guide pour filmer : lireSource (fonction generer-aides, action « source »)
// donne le lien de la vidéo et de sa couverture. Plan B, si Meta ne donne pas la vidéo (musique sous licence,
// lien expiré) : « Regarder sur Instagram » ouvre le lecteur Instagram dans un panneau.
// Exemple : Léa touche la couverture du Reel « tour de main » de @atelierterre, il démarre en grand, avec le son.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Feuille } from "@/components/ui/Feuille";
import { Icone } from "@/components/ui/Icone";
import { ReelSource } from "@/components/aides/ReelSource";
import { lireSource } from "@/lib/aides";
import { supabase, type Idee } from "@/lib/supabase";

type Source = { video: string | null; image: string | null };

// Les liens déjà récupérés, gardés pendant la session (Meta limite à environ 200 appels par heure).
// En mémoire pour l'écran, et dans sessionStorage pour survivre à un rechargement de la page.
const memoire = new Map<string, Source>();
const CLE = "program:source:";

function lireMemoire(id: string): Source | null {
  if (memoire.has(id)) return memoire.get(id)!;
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(sessionStorage.getItem(CLE + id) ?? "null") as Source | null;
    if (s) memoire.set(id, s);
    return s;
  } catch { return null; }
}
function ecrireMemoire(id: string, s: Source) {
  memoire.set(id, s);
  try { sessionStorage.setItem(CLE + id, JSON.stringify(s)); } catch { /* stockage plein ou interdit */ }
}
function oublier(id: string) {
  memoire.delete(id);
  try { sessionStorage.removeItem(CLE + id); } catch { /* rien */ }
}

// La source d'une idée : d'abord la mémoire, sinon un appel (un seul par idée et par session).
// À utiliser dans un composant monté avec key={idee.id}.
function useSource(id: string) {
  const [source, setSource] = useState<Source | null>(() => lireMemoire(id));
  useEffect(() => {
    if (source) return;
    let annule = false;
    lireSource(supabase(), id).then((s) => {
      if (annule) return;
      if (s.video || s.image) ecrireMemoire(id, s);
      setSource(s);
    });
    return () => { annule = true; };
  }, [id, source]);
  return [source, setSource] as const;
}

// La petite image d'une idée gardée (case du calendrier de la semaine)
export function Miniature({ idee, className = "h-16 w-9", style }: { idee: Idee; className?: string; style?: CSSProperties }) {
  const [source] = useSource(idee.id);
  return (
    <span className={`block flex-none overflow-hidden rounded-lg bg-plum ${className}`} style={style}>
      {source?.image && (
        // eslint-disable-next-line @next/next/no-img-element -- image d'Instagram, lien temporaire : pas d'optimisation Next
        <img src={source.image} alt="" draggable={false} className="h-full w-full object-cover" />
      )}
    </span>
  );
}

// La couverture de la carte, et le plein écran au toucher
export function Couverture({ idee, className = "", style }: { idee: Idee; className?: string; style?: CSSProperties }) {
  const [source, setSource] = useSource(idee.id);
  const [pleinEcran, setPleinEcran] = useState(false);
  const [enPause, setEnPause] = useState(true);
  const [instagram, setInstagram] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const estReel = idee.format === "reel";

  // Le toucher qui ouvre le plein écran lance aussi la vidéo : c'est lui qui autorise le son
  function ouvrir() {
    if (!source) return;
    if (estReel && !source.video) { setInstagram(true); return; }
    if (!source.image && !source.video) { setInstagram(true); return; }
    setPleinEcran(true);
    const v = video.current;
    if (v) {
      v.muted = false;
      v.currentTime = 0;
      v.play().then(() => setEnPause(false)).catch(() => setEnPause(true));
    }
  }
  function fermer() {
    video.current?.pause();
    setEnPause(true);
    setPleinEcran(false);
  }
  function lireOuPause() {
    const v = video.current;
    if (!v) return;
    if (v.paused) { v.muted = false; v.play().then(() => setEnPause(false)).catch(() => setEnPause(true)); }
    else { v.pause(); setEnPause(true); }
  }
  // Le lien de la vidéo a expiré ou ne se lit pas : on l'oublie, on passe au plan B
  function videoIllisible() {
    oublier(idee.id);
    setSource((s) => ({ video: null, image: s?.image ?? null }));
    if (pleinEcran) { setPleinEcran(false); setInstagram(true); }
  }

  const forme = `relative block overflow-hidden rounded-[18px] bg-plum ${estReel ? "aspect-[9/16]" : "aspect-[4/5]"} ${className}`;
  const planB = estReel ? !source?.video : !source?.image;

  return (
    <>
      <button type="button" onClick={ouvrir} disabled={!source} className={forme} style={style}
        aria-label={planB ? "Regarder le post d'origine sur Instagram" : estReel ? "Regarder le Reel en plein écran, avec le son" : "Voir la photo en grand"}>
        {!source ? (
          <span className="grid h-full place-items-center px-3 text-center text-sm font-bold text-cream/80">On charge l&apos;aperçu…</span>
        ) : source.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- image d'Instagram, lien temporaire : pas d'optimisation Next
          <img src={source.image} alt={`Le post d'origine de ${idee.compte_source}`} draggable={false} className="h-full w-full object-contain"
            onError={() => setSource((s) => ({ video: s?.video ?? null, image: null }))} />
        ) : (
          <span className="flex h-full flex-col items-center justify-center gap-1 px-3 text-center text-cream">
            <span className="font-serif text-lg italic leading-tight">Pas d&apos;aperçu</span>
            <span className="text-xs text-cream/75">Le post est sur Instagram</span>
          </span>
        )}
        {source && (estReel || planB) && (
          <span className="absolute inset-x-0 bottom-2 mx-auto flex w-fit items-center gap-1 rounded-full bg-cream/95 px-3 py-1.5 text-xs font-extrabold text-plum">
            ▶ {planB ? "Sur Instagram" : "Avec le son"}
          </span>
        )}
      </button>

      {/* Le plein écran et le panneau Instagram sont posés sur la page (portail) : la carte qui penche
          pendant le swipe les enfermerait sinon dans son cadre. */}
      {typeof document !== "undefined" && createPortal(<>
      {/* Le plein écran : toujours monté quand il y a une vidéo, pour pouvoir la lancer dans le toucher */}
        {source && (source.video || source.image) && !planB && (
          <div role="dialog" aria-modal aria-label="Le post d'origine en plein écran"
            className={`fixed inset-0 z-50 bg-plum ${pleinEcran ? "flex" : "hidden"} items-center justify-center`}>
            {estReel && source.video ? (
              <video ref={video} src={source.video} poster={source.image ?? undefined} playsInline preload="none"
                className="h-full w-full object-contain" onClick={lireOuPause} onEnded={() => setEnPause(true)} onError={videoIllisible} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- image d'Instagram, lien temporaire : pas d'optimisation Next
              <img src={source.image ?? ""} alt={`Le post d'origine de ${idee.compte_source}`} className="h-full w-full object-contain" />
            )}
            {estReel && source.video && enPause && pleinEcran && (
              <button type="button" onClick={lireOuPause}
                className="absolute inset-x-0 bottom-[max(32px,env(safe-area-inset-bottom))] mx-auto flex min-h-12 w-fit items-center gap-2 rounded-full bg-cream/95 px-5 text-[15px] font-extrabold text-plum shadow-lg">
                ▶ Regarder avec le son
              </button>
            )}
            <button type="button" onClick={fermer} aria-label="Fermer"
              className="absolute right-4 top-[max(16px,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-cream/95 text-plum">
              <Icone nom="croix" taille={18} />
            </button>
          </div>
        )}

        <Feuille ouverte={instagram} onFermer={() => setInstagram(false)} titre="Le post d'origine">
          <ReelSource url={idee.url_post} />
          <a href={idee.url_post} target="_blank" rel="noreferrer" className="btn btn-ghost">Ouvrir dans Instagram ↗</a>
        </Feuille>
      </>, document.body)}
    </>
  );
}
