"use client";
// E7 Calendrier : la semaine de Léa. Écran à construire (voir docs/projet/ecrans.md).

import Link from "next/link";
import { Protege } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";

export default function PageCalendrier() {
  return (
    <Protege>{() => (
      <Ecran>
        <div>
          <p className="eyebrow">Ta semaine</p>
          <h1 className="mt-1 text-[28px] leading-tight">Ton <em>calendrier</em></h1>
        </div>
        <Vide titre={<>Bientôt <em>ici</em></>} texte="Ta semaine, jour par jour, avec tes posts à cocher."
          action={<Link href="/creer" className="lien">Voir mes posts à préparer</Link>} />
      </Ecran>
    )}</Protege>
  );
}
