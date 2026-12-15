"use client";
// Le cadre « stories Instagram » du guide pour filmer : un écran à la fois.
//
//   ▬▬ ▬▬ ▬▬ ▬▬ ▬▬        ← un trait par écran, celui en cours en prune
//   [ l'écran ]           ← on glisse de droite à gauche pour avancer, de gauche à droite pour revenir
//   ‹               ›     ← les flèches, en plus du geste
//
// Exemple : Léa regarde l'original, glisse vers la gauche, arrive sur « Plan 1 sur 3 ».

import { useRef, type ReactNode, type PointerEvent, type MouseEvent } from "react";

export function Stories({ total, index, onAller, sansFleches = false, children }: {
  total: number;
  index: number;
  onAller: (i: number) => void;
  sansFleches?: boolean; // un écran sans grand média (le dernier) : les flèches cacheraient le contenu
  children: ReactNode;
}) {
  const debut = useRef<{ x: number; y: number } | null>(null);
  const aGlisse = useRef(false);

  function appui(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!e.currentTarget.contains(e.target as Node)) return; // un panneau (portail) n'est pas l'écran
    debut.current = { x: e.clientX, y: e.clientY };
    aGlisse.current = false;
  }
  function lacher(e: PointerEvent<HTMLDivElement>) {
    const d = debut.current;
    debut.current = null;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // un toucher, ou on fait défiler
    aGlisse.current = true;
    setTimeout(() => { aGlisse.current = false; }, 0); // seulement le clic qui suit tout de suite ce glissement
    if (dx < 0 && index < total - 1) onAller(index + 1); // de droite à gauche : on avance
    if (dx > 0 && index > 0) onAller(index - 1);
  }
  // Après un glissement, le clic qui suit ne doit pas lancer la vidéo
  function clicApresGlisse(e: MouseEvent) {
    if (aGlisse.current) { e.preventDefault(); e.stopPropagation(); aGlisse.current = false; }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1}
        aria-label={`Écran ${index + 1} sur ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < index ? "bg-lagoon" : i === index ? "bg-plum" : "bg-line"}`} />
        ))}
      </div>

      <div className="relative touch-pan-y select-none" onPointerDown={appui} onPointerUp={lacher}
        onPointerCancel={() => { debut.current = null; }} onClickCapture={clicApresGlisse}>
        <div key={index} className="apparait">{children}</div>

        {/* Les flèches, au milieu des côtés, en plus du geste */}
        {!sansFleches && index > 0 && (
          <button type="button" onClick={() => onAller(index - 1)} aria-label="Écran précédent"
            className="absolute left-0 top-[38%] z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-2xl font-bold text-plum shadow-md">‹</button>
        )}
        {!sansFleches && index < total - 1 && (
          <button type="button" onClick={() => onAller(index + 1)} aria-label="Écran suivant"
            className="absolute right-0 top-[38%] z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-2xl font-bold text-plum shadow-md">›</button>
        )}
      </div>
    </div>
  );
}

// La taille d'un média « le plus grand possible » : limité par la hauteur de l'écran (moins `reserve`)
// et par la largeur (écran moins les marges). `ratio` = largeur / hauteur (9/16 pour un Reel, 4/5 pour une photo).
export function tailleMedia(reserve: string, ratio: number) {
  return {
    height: `min(calc(100dvh - ${reserve}), calc((min(100vw, 28rem) - 2.5rem) / ${ratio}))`,
    aspectRatio: String(ratio),
  };
}
