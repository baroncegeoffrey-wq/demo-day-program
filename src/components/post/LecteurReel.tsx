"use client";
// L'aperçu du Reel : les clips de Léa joués à la suite, chacun pendant la durée de son plan,
// avec le texte à l'écran du storyboard. Ce n'est pas un montage exporté : c'est un aperçu fidèle
// de ce que donnera le Reel, pour valider avant de programmer.

import { useEffect, useRef, useState } from "react";
import type { Media } from "@/lib/posts";

export interface SegmentReel {
  media: Media | null;        // null : plan pas encore filmé
  duree_s: number;
  texte_ecran: string | null;
  titre: string;
}

export function LecteurReel({ segments, compte }: { segments: SegmentReel[]; compte: string }) {
  // i : le segment joué ; ecoule : millisecondes écoulées dans ce segment
  const [{ i, ecoule }, setPosition] = useState({ i: 0, ecoule: 0 });
  const [lecture, setLecture] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const s = segments[i] ?? segments[0];
  const dureeMs = (s?.duree_s ?? 3) * 1000;

  // L'horloge de l'aperçu : on avance, et on passe au segment suivant à la fin de sa durée
  useEffect(() => {
    if (!lecture || !segments.length) return;
    const t = setInterval(() => {
      setPosition((p) => {
        const d = (segments[p.i]?.duree_s ?? 3) * 1000;
        return p.ecoule + 100 >= d ? { i: (p.i + 1) % segments.length, ecoule: 0 } : { i: p.i, ecoule: p.ecoule + 100 };
      });
    }, 100);
    return () => clearInterval(t);
  }, [lecture, segments]);

  // Chaque clip vidéo repart du début quand son plan commence
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    if (lecture) v.play().catch(() => {});
    else v.pause();
  }, [i, lecture]);

  if (!segments.length) return null;

  return (
    <div className="relative mx-auto aspect-[9/16] w-full max-w-[280px] overflow-hidden rounded-[22px] bg-plum text-cream shadow-[0_18px_30px_-18px_rgba(43,27,61,.65)]">
      <button className="absolute inset-0" aria-label={lecture ? "Mettre en pause" : "Lire"} onClick={() => setLecture(!lecture)}>
        {s.media?.url ? (
          s.media.type === "video"
            ? <video key={s.media.id} ref={video} src={s.media.url} className="h-full w-full object-cover" muted playsInline loop autoPlay />
            // eslint-disable-next-line @next/next/no-img-element
            : <img key={s.media.id} src={s.media.url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center px-6 text-center text-sm font-bold text-cream/70">
            Plan {i + 1} pas encore filmé : {s.titre}
          </span>
        )}
      </button>
      <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(0,0,0,.35),transparent_20%,transparent_60%,rgba(0,0,0,.65))]" />

      {/* Les segments de progression, comme une story */}
      <span className="pointer-events-none absolute inset-x-2.5 top-2.5 flex gap-1">
        {segments.map((_, j) => (
          <i key={j} className="block h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
            <b className="block h-full bg-white" style={{ width: j < i ? "100%" : j === i ? `${(ecoule / dureeMs) * 100}%` : "0%" }} />
          </i>
        ))}
      </span>

      {s.texte_ecran && (
        <span key={`t${i}`} className="apparait pointer-events-none absolute inset-x-4 top-[36%] text-center font-titre text-[22px] font-semibold leading-tight [text-shadow:0_2px_10px_rgba(0,0,0,.7)]">
          {s.texte_ecran}
        </span>
      )}

      <span className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-2 text-sm font-extrabold">
        <span className="grid h-7 w-7 place-items-center rounded-full border-[1.5px] border-white bg-cream font-serif italic text-plum">
          {compte.replace("@", "").slice(0, 1).toUpperCase()}
        </span>
        {compte}
      </span>
      {!lecture && <span className="pointer-events-none absolute inset-0 grid place-items-center text-5xl">▶</span>}
    </div>
  );
}
