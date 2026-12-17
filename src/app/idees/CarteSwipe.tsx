"use client";
// La pile de cartes de l'écran Idées, avec le vrai geste de swipe (événements pointer, sans bibliothèque).
//
//   ← glisser : « Je passe »        glisser → : « Je garde »
//   La carte suit le doigt et penche. Lâchée au-delà de 30 % de la largeur, elle part ; sinon elle revient.
//   Un simple toucher (sans glisser) ouvre toujours le Reel avec le son.
//   ✕ et ♥ lancent la même animation de départ.
//   Derrière : les 2 idées suivantes, décalées et plus petites ; elles avancent pendant le glissement.
//
// Exemple : Léa pousse la carte du Reel « tour de main » vers la droite, « Je garde » apparaît,
// elle lâche, la carte s'envole et l'app lui demande quel jour elle la postera.

import { useRef, useState, type PointerEvent, type MouseEvent } from "react";
import { Icone } from "@/components/ui/Icone";
import type { Idee } from "@/lib/supabase";
import { titreIdee } from "@/lib/aides";
import { Couverture, Miniature } from "./ApercuIdee";

type Action = "gardee" | "ecartee";

// La hauteur de la couverture : assez petite pour laisser voir tout le calendrier de la semaine en 390 × 844
const HAUTEUR = "clamp(10rem, calc(100dvh - 35rem), 24rem)";
const SEUIL = 0.3;      // 30 % de la largeur de l'écran pour valider
const DEPART_MS = 280;  // durée de l'envol

export function CarteSwipe({ idees, rang, total, pleine, chiffres, onAction, onPourquoi }: {
  idees: Idee[];                          // la carte du dessus, puis les suivantes
  rang: number; total: number; pleine: boolean;
  chiffres: (i: Idee) => string;
  onAction: (idee: Idee, action: Action) => void;
  onPourquoi: () => void;
}) {
  const carte = idees[0];
  const [dx, setDx] = useState(0);
  const [etat, setEtat] = useState<"repos" | "glisse" | "depart">("repos");
  const debut = useRef<{ x: number; y: number; id: number } | null>(null);
  const aGlisse = useRef(false);

  const largeurEcran = () => Math.min(typeof window === "undefined" ? 390 : window.innerWidth, 448);
  const progres = Math.min(1, Math.abs(dx) / (largeurEcran() * SEUIL)); // 0 au repos, 1 au seuil

  function partir(action: Action) {
    if (etat === "depart") return;
    if (action === "gardee" && pleine) { setEtat("repos"); setDx(0); return; } // la semaine est pleine
    setEtat("depart");
    setDx((action === "gardee" ? 1 : -1) * largeurEcran() * 1.3);
    window.setTimeout(() => onAction(carte, action), DEPART_MS);
  }

  function appui(e: PointerEvent<HTMLDivElement>) {
    if (etat === "depart" || (e.pointerType === "mouse" && e.button !== 0)) return;
    // Le plein écran et les panneaux sont des portails : leurs événements remontent jusqu'ici sans être dans la carte
    if (!e.currentTarget.contains(e.target as Node)) return;
    debut.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    aGlisse.current = false;
  }
  function mouvement(e: PointerEvent<HTMLDivElement>) {
    const d = debut.current;
    if (!d || d.id !== e.pointerId) return;
    const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (!aGlisse.current) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;          // encore un toucher
      if (Math.abs(my) > Math.abs(mx)) { debut.current = null; return; } // on fait défiler la page
      aGlisse.current = true;
      // On ne capture le doigt qu'une fois le glissement commencé : un simple toucher reste un clic sur la couverture
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché : on continue sans capture */ }
      setEtat("glisse");
    }
    setDx(mx);
  }
  function lacher() {
    if (!debut.current) return;
    debut.current = null;
    if (!aGlisse.current) return;
    if (Math.abs(dx) > largeurEcran() * SEUIL) partir(dx > 0 ? "gardee" : "ecartee");
    else { setEtat("repos"); setDx(0); }
  }
  // Après un glissement, le clic qui suit ne doit pas ouvrir le Reel ni le « Pourquoi »
  function clicApresGlisse(e: MouseEvent) {
    if (aGlisse.current) { e.preventDefault(); e.stopPropagation(); aGlisse.current = false; }
  }

  const rotation = Math.max(-12, Math.min(12, dx / 18));
  const style = {
    transform: `translateX(${dx}px) rotate(${rotation}deg)`,
    transition: etat === "glisse" ? "none" : `transform ${DEPART_MS}ms ease-out, opacity ${DEPART_MS}ms ease-out`,
    opacity: etat === "depart" ? 0 : 1,
  };
  const largeur = `calc(${HAUTEUR} * 9 / 16 + 1.5rem)`;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: largeur, maxWidth: "100%" }}>
        {/* Les 2 cartes suivantes, derrière : décalées vers le bas et plus petites. Elles avancent pendant le glissement. */}
        {[2, 1].map((n) => idees[n] && (
          <div key={idees[n].id} aria-hidden
            className="card absolute inset-0 flex origin-bottom flex-col gap-1.5 !p-3 shadow-[0_10px_24px_-18px_rgba(43,27,61,.6)]"
            style={{
              transform: `translateY(${(n - progres) * 22}px) scale(${1 - (n - progres) * 0.07})`,
              transition: etat === "glisse" ? "none" : `transform ${DEPART_MS}ms ease-out`,
              background: n === 2 ? "var(--line)" : undefined, // la plus lointaine, un ton plus sable
            }}>
            <Miniature idee={idees[n]} className="w-full !rounded-[18px]" style={{ height: HAUTEUR }} />
          </div>
        ))}

        {/* La carte du dessus */}
        <article key={carte.id}
          className="card apparait relative flex touch-pan-y select-none flex-col gap-1.5 !p-3 !pb-10 shadow-[0_18px_30px_-20px_rgba(43,27,61,.6)]"
          style={style}
          onPointerDown={appui} onPointerMove={mouvement} onPointerUp={lacher} onPointerCancel={lacher} onClickCapture={clicApresGlisse}>
          <Couverture key={carte.id} idee={carte} className="w-full" style={{ height: HAUTEUR }} />

          {/* Les badges pendant le glissement */}
          <span aria-hidden className="pointer-events-none absolute left-5 top-6 -rotate-12 rounded-lg border-2 border-lagoon bg-lagoon px-2.5 py-1 font-titre text-base text-white"
            style={{ opacity: dx > 0 ? progres : 0 }}>Je garde</span>
          <span aria-hidden className="pointer-events-none absolute right-5 top-6 rotate-12 rounded-lg border-2 border-plum bg-plum px-2.5 py-1 font-titre text-base text-cream"
            style={{ opacity: dx < 0 ? progres : 0 }}>Je passe</span>

          <p className="eyebrow m-0 mt-1 flex justify-between !text-lagoon">
            <span>Ta version</span><span className="!text-muted">{rang} / {total}</span>
          </p>
          {/* Un toucher sur le titre : « Pourquoi on te la propose » */}
          <button type="button" onClick={onPourquoi} className="text-left" aria-label={`${titreIdee(carte)}. Pourquoi on te la propose`}>
            <h2 className="line-clamp-2 text-[16px] leading-tight">{titreIdee(carte)} <span className="text-lagoon">ⓘ</span></h2>
          </button>
          <p className="m-0 truncate text-[13px] font-bold text-muted">{chiffres(carte)}</p>
        </article>
      </div>

      {/* ✕ et ♥ : ronds et blancs, centrés sous la carte, ils chevauchent son bas (la marge, jamais le titre) */}
      <div className="relative z-10 -mt-7 flex items-center gap-10">
        <button className="rond !h-14 !w-14 !bg-white" aria-label="Passer cette idée" onClick={() => partir("ecartee")}><Icone nom="croix" /></button>
        <button className={`rond !h-14 !w-14 !bg-white text-lagoon ${pleine ? "opacity-40" : ""}`} disabled={pleine}
          aria-label={pleine ? "Ta semaine est pleine" : "Garder cette idée"} onClick={() => partir("gardee")}>
          <Icone nom="coeur" plein />
        </button>
      </div>
    </div>
  );
}
