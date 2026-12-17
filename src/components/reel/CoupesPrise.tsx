"use client";
// « Tes coupes » : une seule prise, un passage par exercice. L'IA propose, la créatrice corrige.
//
// Exemple : Geoffrey a filmé squats, burpees et fentes d'une traite. L'app propose 3 passages.
// Il enlève les fentes, recule la fin des burpees d'une demi-seconde, puis « Remonter avec ces coupes ».

import { useRef, useState } from "react";
import { Icone } from "@/components/ui/Icone";
import { couperIci, PASSAGE_MIN, type Passage } from "../../../supabase/functions/_shared/coupes";

const temps = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

export function CoupesPrise({ src, duree, passages, analyse, occupe, dureeOriginal, dureeReel, surAnalyser, surValider, surDuree }: {
  src: string;
  duree: number;
  passages: Passage[];
  analyse: "en_cours" | "fait" | "echec";
  occupe: boolean;
  dureeOriginal: number;
  dureeReel: "original" | "tout";
  surAnalyser: () => void;
  surValider: (p: Passage[]) => void;
  surDuree: (d: "original" | "tout") => void; // change la durée du Reel et le remonte
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [brouillon, setBrouillon] = useState<Passage[] | null>(null); // null : rien de modifié
  const [ouvert, setOuvert] = useState(false);
  const [t, setT] = useState(0);
  const liste = brouillon ?? passages;
  const gardes = liste.filter((p) => p.garde).length;
  const utile = passages.length > 1 ? passages.filter((p) => p.garde).reduce((s, p) => s + p.fin_s - p.debut_s, 0) : 0; // sans les temps morts

  function changer(i: number, champ: Partial<Passage>) {
    setBrouillon(liste.map((p, k) => (k === i ? { ...p, ...champ } : p)));
  }
  // Déplace un bord d'une demi-seconde, sans marcher sur le passage voisin
  function bord(i: number, quel: "debut_s" | "fin_s", pas: number) {
    const p = liste[i];
    const v = quel === "debut_s"
      ? Math.max(liste[i - 1]?.fin_s ?? 0, Math.min(p.debut_s + pas, p.fin_s - PASSAGE_MIN))
      : Math.min(liste[i + 1]?.debut_s ?? duree, Math.max(p.fin_s + pas, p.debut_s + PASSAGE_MIN));
    changer(i, { [quel]: Math.round(v * 100) / 100 });
    if (video.current) video.current.currentTime = v;
  }

  if (analyse === "en_cours") {
    return <p className="insight m-0 animate-pulse text-sm"><b>Program regarde ta vidéo</b> pour couper à chaque changement d&apos;exercice. Compte 20 à 60 secondes.</p>;
  }
  const resume = passages.length > 1
    ? <><b>{passages.filter((p) => p.garde).length} passages</b> : {passages.filter((p) => p.garde).map((p) => p.nom).join(", ")}</>
    : analyse === "echec" ? <><b>Les coupes n&apos;ont pas pu être trouvées.</b> Tu peux couper toi-même.</> : <>Une seule action trouvée : rien à couper.</>;

  return (
    <section className="card flex flex-col gap-3 !p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-sm"><span className="block font-extrabold">Tes coupes</span><span className="text-muted">{resume}</span></p>
        <button type="button" className="lien flex-none text-sm" onClick={() => { setOuvert(!ouvert); setBrouillon(null); }}>{ouvert ? "Fermer" : "Modifier"}</button>
      </div>
      {!ouvert && utile > dureeOriginal + 1 && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Durée du Reel">
          {([["original", "Comme l'original", dureeOriginal], ["tout", "Tout garder", utile]] as const).map(([d, nom, s]) => (
            <button key={d} type="button" aria-pressed={dureeReel === d} disabled={occupe} onClick={() => { if (dureeReel !== d) surDuree(d); }}
              className={`min-h-12 rounded-2xl border px-2 text-sm font-extrabold ${dureeReel === d ? "border-plum bg-plum text-white" : "border-line bg-paper"}`}>
              {nom}<span className="block text-[12px] font-semibold opacity-75">environ {Math.round(s)} s</span>
            </button>
          ))}
        </div>
      )}
      {ouvert && (
        <>
          <video ref={video} src={src} controls playsInline muted preload="metadata" onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
            className="mx-auto max-h-72 rounded-2xl bg-plum" />
          <button type="button" className="btn btn-ghost !min-h-11 !text-sm" onClick={() => setBrouillon(couperIci(liste, t, duree))}>✂ Couper ici ({temps(t)})</button>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {liste.map((p, i) => (
              <li key={i} className={`flex flex-col gap-2 rounded-2xl border border-line bg-paper p-2.5 text-[13px] ${p.garde ? "" : "opacity-50"}`}>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" className="min-w-0 flex-1 truncate text-left font-extrabold" onClick={() => { if (video.current) { video.current.currentTime = p.debut_s; video.current.play().catch(() => {}); } }}>
                    ▶ {i + 1}. {p.nom} <span className="font-semibold text-muted">{temps(p.debut_s)} → {temps(p.fin_s)}</span>
                  </button>
                  <button type="button" className="lien flex-none" onClick={() => changer(i, { garde: !p.garde })}>{p.garde ? "Enlever" : "Remettre"}</button>
                </div>
                {p.garde && (
                  <div className="grid grid-cols-2 gap-2">
                    {(["debut_s", "fin_s"] as const).map((q) => (
                      <span key={q} className="flex items-center justify-between rounded-full bg-line px-1">
                        <button type="button" aria-label={`${q === "debut_s" ? "Début" : "Fin"} une demi-seconde plus tôt`} className="h-10 w-10 font-extrabold" onClick={() => bord(i, q, -0.5)}>−</button>
                        <span className="font-bold">{q === "debut_s" ? "Début" : "Fin"}</span>
                        <button type="button" aria-label={`${q === "debut_s" ? "Début" : "Fin"} une demi-seconde plus tard`} className="h-10 w-10 font-extrabold" onClick={() => bord(i, q, 0.5)}>+</button>
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <button type="button" className="btn" disabled={occupe || !brouillon || gardes === 0} onClick={() => { surValider(liste); setOuvert(false); setBrouillon(null); }}>Remonter avec ces coupes</button>
          <button type="button" className="lien self-center text-sm" disabled={occupe} onClick={() => { setOuvert(false); setBrouillon(null); surAnalyser(); }}><Icone nom="recharger" taille={14} /> Refaire l&apos;analyse</button>
        </>
      )}
    </section>
  );
}
