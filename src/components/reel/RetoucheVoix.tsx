"use client";
// « Dis ce que tu veux changer » : la créatrice parle (ou écrit), Gemini change le montage, le Reel se remonte.
//
// Exemple avec Léa : elle appuie sur le micro et dit « texte plus gros, en rose, et enlève le ralenti ».
// Réponse : « Texte agrandi en rose, ralenti enlevé sur le dernier plan. » Le Reel se remonte tout seul.
// La dictée utilise la reconnaissance vocale du navigateur (Chrome, Safari) : rien à installer.

import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/ui/Icone";

interface Reconnaissance {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void;
}

const EXEMPLES = ["Texte plus gros", "Enlève le ralenti", "Couleurs plus chaudes", "Une musique plus énergique"];

export function RetoucheVoix({ surDemande, occupe, reponse }: {
  surDemande: (texte: string) => Promise<void>;
  occupe: boolean;
  reponse: string | null;
}) {
  const [texte, setTexte] = useState("");
  const [ecoute, setEcoute] = useState(false);
  const [micro, setMicro] = useState(false);
  const rec = useRef<Reconnaissance | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Reconnaissance; webkitSpeechRecognition?: new () => Reconnaissance };
    const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = "fr-FR"; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => setTexte(Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setEcoute(false);
    r.onerror = () => setEcoute(false);
    rec.current = r;
    const t = setTimeout(() => setMicro(true), 0);
    return () => { clearTimeout(t); r.onend = null; r.stop(); };
  }, []);

  function parler() {
    if (!rec.current) return;
    if (ecoute) { rec.current.stop(); return; }
    setTexte(""); setEcoute(true);
    try { rec.current.start(); } catch { setEcoute(false); }
  }

  async function envoyer(t = texte) {
    if (!t.trim() || occupe) return;
    await surDemande(t.trim());
    setTexte("");
  }

  return (
    <section className="card flex flex-col gap-2.5 !p-3.5">
      <div className="flex items-center justify-between">
        <span className="eyebrow !text-lagoon">✦ Retouche ton Reel</span>
        <span className="text-xs font-bold text-muted">à la voix ou à l&apos;écrit</span>
      </div>
      {reponse && <p className="apparait m-0 rounded-2xl bg-soft px-3 py-2 text-[14px] text-plum">{reponse}</p>}
      <div className="flex items-center gap-2">
        {micro && (
          <button onClick={parler} disabled={occupe} aria-label={ecoute ? "Arrêter la dictée" : "Parler"}
            className={`grid h-12 w-12 flex-none place-items-center rounded-full text-white transition ${ecoute ? "animate-pulse bg-plum" : "bg-lagoon"}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          </button>
        )}
        <input className="champ" value={texte} onChange={(e) => setTexte(e.target.value)} disabled={occupe}
          placeholder={ecoute ? "Je t'écoute…" : "Ex. : texte plus gros, enlève le ralenti"}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); envoyer(); } }} />
        <button onClick={() => envoyer()} disabled={occupe || !texte.trim()} aria-label="Appliquer"
          className="grid h-12 w-12 flex-none place-items-center rounded-full border border-line bg-paper text-lagoon disabled:opacity-40">
          {occupe ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-lagoon border-t-transparent" /> : <Icone nom="fleche" taille={20} />}
        </button>
      </div>
      {!texte && !occupe && (
        <div className="flex flex-wrap gap-1.5">
          {EXEMPLES.map((x) => (
            <button key={x} onClick={() => envoyer(x)} className="chip chip-o !min-h-8 !px-3 !text-[12px]">{x}</button>
          ))}
        </div>
      )}
    </section>
  );
}
