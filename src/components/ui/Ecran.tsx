"use client";
// La coquille de chaque écran : l'en-tête (logo + profil), le contenu, la barre du bas.
// Tout tient dans une colonne de téléphone (max-w-md), comme le prototype.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { Icone, type NomIcone } from "./Icone";

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-lagoon font-titre text-lg font-semibold text-cream">p</span>
      <span className="leading-none">
        <span className="block font-titre text-[22px] font-semibold">pro<em className="kw text-[24px]">gram</em></span>
        <span className="eyebrow !text-[9px] !text-plum">Ton copilote contenu</span>
      </span>
    </span>
  );
}

// Le prénom de la créatrice connectée (pour l'avatar). La RLS ne renvoie que sa ligne.
export function usePrenom() {
  const [prenom, setPrenom] = useState<string | null>(null);
  useEffect(() => {
    supabase().from("creatrice").select("prenom").maybeSingle().then(({ data }) => setPrenom(data?.prenom ?? null));
  }, []);
  return prenom;
}

export function EnTete() {
  const prenom = usePrenom();
  return (
    <header className="flex min-h-11 items-center justify-between">
      <Link href="/accueil" aria-label="Accueil"><Logo /></Link>
      <Link href="/profil" aria-label="Mon profil"
        className="grid h-11 w-11 place-items-center rounded-full bg-plum font-serif text-xl italic text-cream">
        {(prenom ?? "·").slice(0, 1).toUpperCase()}
      </Link>
    </header>
  );
}

// Barre de titre d'un écran secondaire : retour, titre, action à droite
export function Barre({ retour, titre, droite }: { retour: string; titre: string; droite?: ReactNode }) {
  return (
    <header className="grid min-h-11 grid-cols-[44px_1fr_44px] items-center text-center">
      <Link href={retour} aria-label="Retour" className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper">
        <Icone nom="gauche" taille={20} />
      </Link>
      <h2 className="text-lg">{titre}</h2>
      <span className="grid place-items-center">{droite}</span>
    </header>
  );
}

const ONGLETS: { href: string; label: string; icone: NomIcone }[] = [
  { href: "/accueil", label: "Accueil", icone: "accueil" },
  { href: "/idees", label: "Idées", icone: "idees" },
  { href: "/creer", label: "Créer", icone: "plus" },
  { href: "/calendrier", label: "Calendrier", icone: "calendrier" },
  { href: "/stats", label: "Stats", icone: "stats" },
];

export function BarreDuBas() {
  const chemin = usePathname();
  return (
    // Une pilule flottante (maquette V1) : crème translucide, flou, fin bord blanc, ombre douce
    <nav aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-md px-[14px] pb-[max(14px,env(safe-area-inset-bottom))]">
      <div className="grid grid-cols-5 gap-0.5 rounded-full border border-white/80 bg-[rgba(255,253,248,.8)] p-1.5 shadow-[0_12px_32px_-12px_rgba(43,27,61,.35)] [-webkit-backdrop-filter:blur(16px)_saturate(1.5)] [backdrop-filter:blur(16px)_saturate(1.5)]">
        {ONGLETS.map((o) => {
          // Le storyboard d'une idée (/idees/[id]) fait partie de « Créer »
          const dansCreer = chemin.startsWith("/idees/");
          const actif = o.href === "/creer" ? chemin.startsWith("/creer") || dansCreer
            : o.href === "/idees" ? chemin === "/idees" : chemin === o.href || chemin.startsWith(o.href + "/");
          if (o.icone === "plus") {
            return (
              <Link key={o.href} href={o.href} aria-current={actif ? "page" : undefined}
                className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-extrabold text-lagoon">
                <span className="-mt-1.5 grid h-[34px] w-[34px] place-items-center rounded-xl bg-lagoon text-white shadow-[0_6px_14px_-6px_rgba(15,125,116,.7)]"><Icone nom="plus" taille={22} /></span>
                {o.label}
              </Link>
            );
          }
          return (
            <Link key={o.href} href={o.href} aria-current={actif ? "page" : undefined}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold text-plum ${actif ? "bg-[rgba(43,27,61,.1)]" : ""}`}>
              <Icone nom={o.icone} taille={22} />
              {o.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Un écran complet. `barre={false}` pour les écrans plein cadre (storyboard).
export function Ecran({ children, barre = true, entete = true }: { children: ReactNode; barre?: boolean; entete?: boolean }) {
  return (
    <>
      <main className={`apparait mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-5 ${barre ? "pb-28" : "pb-6"}`}>
        {entete && <EnTete />}
        {children}
      </main>
      {barre && <BarreDuBas />}
    </>
  );
}

// Le bouton principal collé en bas de l'écran, au-dessus de la barre (sous le pouce)
export function ActionDuBas({ children, auDessusDeLaBarre = true }: { children: ReactNode; auDessusDeLaBarre?: boolean }) {
  return (
    <div className={`sticky z-20 -mx-5 mt-auto bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5 ${auDessusDeLaBarre ? "bottom-24" : "bottom-0 pb-4"}`}>
      {children}
    </div>
  );
}

export function Vide({ titre, texte, action }: { titre: ReactNode; texte: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-14 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-full border-[1.5px] border-lagoon bg-soft text-lagoon"><Icone nom="idees" taille={30} /></span>
      <h2 className="text-2xl">{titre}</h2>
      <p className="m-0 max-w-72 text-muted">{texte}</p>
      {action}
    </div>
  );
}
