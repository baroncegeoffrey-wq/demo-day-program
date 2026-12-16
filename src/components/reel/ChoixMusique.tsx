"use client";
// La musique du Reel : le son de la vidéo d'origine, un son tendance, ou une recherche.
// Le son choisi est mixé dans le Reel monté, avec les coupes calées sur ses temps.

import { useCallback, useEffect, useRef, useState } from "react";
import { Feuille } from "@/components/ui/Feuille";
import { supabase } from "@/lib/supabase";
import { chercherSons, type Audio, type Son } from "@/lib/montage";

type Onglet = "tendance" | "original" | "recherche";

export function ChoixMusique({ audio, compteSource, surChoix, ouvrirAvec, sonOriginal = null, cache = false, photos = false }: {
  audio: Audio | null;
  compteSource: string;             // pour retrouver le son de la vidéo d'origine
  surChoix: (son: Son | null) => void;
  ouvrirAvec?: string | null;       // une recherche demandée à la voix : on ouvre la liste dessus
  sonOriginal?: Son | null;         // le son exact de la vidéo d'origine (lu depuis la vidéo)
  photos?: boolean;                 // un post photo : la musique est facultative, et le transforme en Reel
  cache?: boolean;                  // le choix rapide est affiché : on garde seulement la liste complète
}) {
  const [ouvert, setOuvert] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>("tendance");
  const [recherche, setRecherche] = useState("");
  const [sons, setSons] = useState<Son[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ecoute, setEcoute] = useState<string | null>(null);
  const lecteur = useRef<HTMLAudioElement | null>(null);

  const charger = useCallback(async (o: Onglet, q: string) => {
    setSons(null); setErreur(null); setNote(null);
    try {
      const sb = supabase();
      const nom = compteSource.replace(/^@/, "");
      if (o === "tendance") { setSons(await chercherSons(sb, undefined, "music")); return; }
      if (o === "original") {
        if (sonOriginal) { setSons([sonOriginal]); return; }
        const r = await chercherSons(sb, nom, "original_sound");
        if (!r.length) setNote(`Le son de @${nom} n'est pas disponible pour les applis. Voici les sons tendance.`);
        setSons(r.length ? r : await chercherSons(sb, undefined, "music"));
        return;
      }
      // Recherche : la phrase entière, puis chaque mot important, puis les tendances
      let r = q.trim() ? await chercherSons(sb, q) : [];
      const mots = q.split(/\s+/).filter((m) => m.length > 3 && !/^(musique|tendance|plus|son|sons)$/i.test(m));
      for (const m of mots) { if (r.length) break; r = await chercherSons(sb, m); }
      if (!r.length) { setNote(`Rien trouvé pour « ${q} ». Voici les sons tendance.`); r = await chercherSons(sb, undefined, "music"); }
      setSons(r);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e)); setSons([]);
    }
  }, [compteSource, sonOriginal]);

  // Une recherche dictée (« une musique plus énergique ») ouvre la liste sur cette recherche
  useEffect(() => {
    if (!ouvrirAvec) return;
    const t = setTimeout(() => { setRecherche(ouvrirAvec); setOnglet("recherche"); setOuvert(true); charger("recherche", ouvrirAvec); }, 0);
    return () => clearTimeout(t);
  }, [ouvrirAvec, charger]);

  function ouvrir() {
    const o = sonOriginal && !audio ? "original" : onglet;
    setOnglet(o); setOuvert(true); if (!sons || o !== onglet) charger(o, recherche);
  }
  function changer(o: Onglet) { setOnglet(o); if (o !== "recherche") charger(o, ""); else setSons([]); }
  function jouer(s: Son) {
    lecteur.current?.pause();
    if (ecoute === s.id || !s.apercu) { setEcoute(null); return; }
    const a = new window.Audio(s.apercu); a.play().catch(() => setEcoute(null)); a.onended = () => setEcoute(null);
    lecteur.current = a; setEcoute(s.id);
  }
  function fermer() { lecteur.current?.pause(); setEcoute(null); setOuvert(false); }

  return (
    <>
      {!cache && <button onClick={ouvrir} className={`card flex items-center gap-3 !p-3 text-left ${audio || photos ? "" : "!border-2 !border-lagoon"}`}>
        <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-plum text-[20px] text-cream">♪</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-extrabold text-muted">Musique</span>
          <b className="truncate font-titre text-[15px]">{audio ? audio.titre ?? "Son choisi" : photos ? "Facultative" : "Ajoute une musique à ton Reel"}</b>
          {photos && !audio && <span className="text-[13px] text-muted">Tes photos défileront en Reel</span>}
          {audio?.artiste && <span className="truncate text-[13px] text-muted">{audio.artiste}</span>}
        </span>
        <span className="text-sm font-extrabold text-lagoon">{audio ? "Changer" : "+ Ajouter"}</span>
      </button>}

      <Feuille ouverte={ouvert} onFermer={fermer} titre={photos ? "Tes photos en musique" : "La musique de ton Reel"}>
        {photos && <p className="m-0 text-[14px]">Instagram n&apos;accepte pas de musique sur un carrousel envoyé par une appli. Avec une musique, tes photos défilent toutes seules, en Reel.</p>}
        <div className="flex rounded-full bg-line p-0.5 text-[13px] font-extrabold">
          {([["tendance", "Tendance"], ["original", "Son de l'original"], ["recherche", "Chercher"]] as const).map(([o, l]) => (
            <button key={o} onClick={() => changer(o)} className={`flex-1 rounded-full px-2 py-2 ${onglet === o ? "bg-paper text-plum shadow-sm" : "text-muted"}`}>{l}</button>
          ))}
        </div>
        {onglet === "recherche" && (
          <div className="flex gap-2">
            <input className="champ" placeholder="Ex. : rap motivation, son gym" value={recherche} onChange={(e) => setRecherche(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") charger("recherche", recherche); }} />
            <button className="btn btn-ghost !w-auto" onClick={() => charger("recherche", recherche)}>OK</button>
          </div>
        )}
        {erreur && <p className="insight m-0 !border-plum text-sm">{erreur}</p>}
        {note && <p className="m-0 text-[13px] text-muted">{note}</p>}
        {sons === null && <p className="m-0 animate-pulse text-sm text-muted">On cherche les sons…</p>}
        {sons && !sons.length && !erreur && <p className="m-0 text-sm text-muted">Aucun son trouvé.</p>}
        <ul className="m-0 flex max-h-[50vh] list-none flex-col gap-1.5 overflow-y-auto p-0">
          {sons?.map((s) => (
            <li key={s.id} className={`flex items-center gap-3 rounded-2xl border p-2 ${audio?.id === s.id ? "border-lagoon bg-soft" : "border-line bg-paper"}`}>
              <button onClick={() => jouer(s)} disabled={!s.apercu} aria-label={ecoute === s.id ? "Arrêter" : "Écouter"}
                className="grid h-10 w-10 flex-none place-items-center rounded-full bg-plum text-cream disabled:opacity-30">
                {ecoute === s.id ? "■" : "▶"}
              </button>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-[14px]">{s.titre}</b>
                <span className="truncate text-[12px] text-muted">{[s.artiste, s.duree_s ? `${s.duree_s} s` : null].filter(Boolean).join(" · ")}</span>
              </span>
              <button onClick={() => { surChoix(s); fermer(); }} className="chip !min-h-8 !bg-lagoon !text-[12px] !text-white">Choisir</button>
            </li>
          ))}
        </ul>
        <button onClick={() => { surChoix(null); fermer(); }} className="lien self-center text-sm">{photos ? "Sans musique (garder mes photos)" : "Sans musique (garder le son de mes vidéos)"}</button>
        <p className="m-0 text-xs text-muted">Le son choisi est mixé dans ton Reel, et {photos ? "les photos changent" : "les coupes tombent"} sur ses temps.</p>
      </Feuille>
    </>
  );
}
