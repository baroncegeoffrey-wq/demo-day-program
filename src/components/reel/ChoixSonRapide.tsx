"use client";
// Le son en un geste, AVANT DE TOURNER (ou avant le montage, si elle ne l'a pas encore choisi) : la liste est là, dans la carte, sans panneau à ouvrir.
//
// Exemple avec Léa : elle a vu l'aperçu de son Reel. Avant de filmer, la carte lui montre le son de la vidéo d'origine (s'il est audible)
// et les 6 sons tendance du moment. Elle touche ▶ pour écouter, puis « Choisir ». Elle sait sur quoi elle tourne,
// et le montage se cale ensuite sur cette musique.

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { chercherSons, type Son } from "@/lib/montage";

export function ChoixSonRapide({ sonOriginal, verificationEnCours, surChoix, autresSons, avantTournage = false, unePrise = false, occupe = false }: {
  sonOriginal: Son | null;        // le son de la vidéo d'origine, seulement s'il est audible
  verificationEnCours: boolean;   // on écoute encore la vidéo d'origine
  surChoix: (son: Son | null) => void;
  autresSons: () => void;         // ouvre la recherche complète
  avantTournage?: boolean;        // elle n'a pas encore filmé
  unePrise?: boolean;             // une seule prise : elle jouera la scène sur le son de l'original
  occupe?: boolean;               // le choix s'enregistre
}) {
  const [sons, setSons] = useState<Son[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [joue, setJoue] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let fini = false;
    chercherSons(supabase())
      .then((s) => { if (!fini) setSons(s.filter((x) => x.apercu).slice(0, 6)); })
      .catch((e) => { if (!fini) { setSons([]); setErreur(e instanceof Error ? e.message : String(e)); } });
    return () => { fini = true; audio.current?.pause(); };
  }, []);

  function ecouter(s: Son) {
    if (!s.apercu) return;
    if (joue === s.id) { audio.current?.pause(); setJoue(null); return; }
    audio.current?.pause();
    const a = new Audio(s.apercu);
    a.volume = 0.9;
    a.play().catch(() => {});
    a.onended = () => setJoue(null);
    audio.current = a;
    setJoue(s.id);
  }

  function choisir(s: Son | null) {
    audio.current?.pause();
    setJoue(null);
    surChoix(s);
  }

  const liste = [...(sonOriginal ? [sonOriginal] : []), ...(sons ?? [])];

  return (
    <div className="card flex flex-col gap-3 !border-2 !border-lagoon">
      <div>
        <p className="m-0 text-[13px] font-extrabold text-lagoon">{avantTournage ? "Avant de filmer" : "Dernière étape"}</p>
        <b className="font-titre text-[20px] leading-snug">{avantTournage ? "Choisis ta musique" : "Choisis ta musique, on monte dessus"}</b>
        <p className="m-0 mt-1 text-[13px] text-muted">{avantTournage ? "Tu sauras sur quoi tu tournes, et le montage se calera dessus. Tu pourras en changer après." : "Les coupes tombent sur les temps de la musique. Tu pourras en changer après."}</p>
      </div>

      {verificationEnCours && <p className="m-0 animate-pulse text-[13px] text-muted">On écoute la vidéo d&apos;origine…</p>}
      {!verificationEnCours && !sonOriginal && (
        <p className="m-0 rounded-xl bg-soft px-3 py-2 text-[13px] text-muted">Instagram ne donne pas le son de la vidéo d&apos;origine (musique protégée). Prends un son tendance ci-dessous.</p>
      )}

      {sons === null && <p className="m-0 animate-pulse text-[13px] text-muted">On cherche les sons tendance…</p>}
      {erreur && <p className="m-0 text-[13px] text-muted">Sons tendance indisponibles pour l&apos;instant ({erreur}).</p>}

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {liste.map((s) => (
          <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-paper p-2">
            <button onClick={() => ecouter(s)} aria-label={joue === s.id ? "Arrêter" : "Écouter"}
              className="grid h-11 w-11 flex-none place-items-center rounded-full bg-plum text-[15px] text-cream">
              {joue === s.id ? "■" : "▶"}
            </button>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[14px]">{s.id === "original" ? "Le son de la vidéo d'origine" : s.titre ?? "Son tendance"}</b>
              <span className="block truncate text-[12px] text-muted">{s.id === "original" ? unePrise ? "Recommandé : tu joues la scène dessus" : "Recommandé : tes plans suivent déjà son rythme" : s.artiste ?? ""}</span>
            </span>
            <button onClick={() => choisir(s)} disabled={occupe} className="min-h-11 flex-none disabled:opacity-50 rounded-full bg-lagoon px-3 py-2 text-[13px] font-extrabold text-white">
              {avantTournage ? "Choisir" : "Monter dessus"}
            </button>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between text-sm">
        <button className="lien" onClick={autresSons}>Chercher un autre son</button>
        <button className="lien" disabled={occupe} onClick={() => choisir(null)}>Sans musique</button>
      </div>
    </div>
  );
}
