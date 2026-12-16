"use client";
// Le post photo tel qu'il sera sur Instagram : une photo, ou un carrousel qu'on fait glisser.
//
// Exemple avec Léa : ses 3 photos de bagues. Elle glisse, voit « 2/3 » et les points, et peut reprendre une photo.

import { useRef, useState } from "react";
import type { Media } from "@/lib/posts";

export function ApercuPhotos({ medias, compte, legende }: { medias: Media[]; compte: string; legende?: string }) {
  const [vue, setVue] = useState(0);
  const [absentes, setAbsentes] = useState<string[]>([]); // fichiers introuvables
  const bande = useRef<HTMLDivElement>(null);
  const nom = compte.replace(/^@/, "");
  const n = medias.length;
  if (!n) return <p className="insight m-0">Aucune photo pour l&apos;instant.</p>;
  return (
    <figure className="m-0 overflow-hidden rounded-[20px] border border-line bg-paper">
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-plum font-serif text-[15px] italic text-cream">{nom.charAt(0).toUpperCase()}</span>
        <b className="text-[14px]">{nom}</b>
      </div>
      <div className="relative">
        <div ref={bande} onScroll={(e) => setVue(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]">
          {medias.map((m, i) => (m.url && !absentes.includes(m.id) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={m.id} src={m.url} alt={`Photo ${i + 1} sur ${n}`} draggable={false} onError={() => setAbsentes((x) => [...x, m.id])}
              className="aspect-[4/5] w-full flex-none snap-center bg-plum object-cover" />
          ) : (
            <span key={m.id} className="grid aspect-[4/5] w-full flex-none snap-center place-items-center bg-soft px-8 text-center text-[14px] text-muted">
              Cette photo n&apos;est plus disponible dans l&apos;app.
            </span>
          )))}
        </div>
        {n > 1 && <span className="absolute right-3 top-3 rounded-full bg-plum/75 px-2.5 py-1 text-[12px] font-bold text-cream">{vue + 1}/{n}</span>}
      </div>
      {n > 1 && (
        <div className="flex justify-center pt-1">
          {medias.map((m, i) => (
            <button key={m.id} type="button" aria-label={`Voir la photo ${i + 1}`} className="grid h-8 w-5 place-items-center"
              onClick={() => bande.current?.scrollTo({ left: i * (bande.current?.clientWidth ?? 0), behavior: "smooth" })}>
              <span className={`h-1.5 w-1.5 rounded-full ${i === vue ? "bg-lagoon" : "bg-line"}`} />
            </button>
          ))}
        </div>
      )}
      {legende && <figcaption className="line-clamp-2 px-3 pb-3 pt-2 text-[14px]"><b>{nom}</b> {legende}</figcaption>}
    </figure>
  );
}
