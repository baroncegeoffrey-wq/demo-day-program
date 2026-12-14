"use client";
// E9 Stats : les meilleurs posts du mois. Écran à construire (voir docs/projet/ecrans.md).

import Link from "next/link";
import { Protege } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";

export default function PageStats() {
  return (
    <Protege>{() => (
      <Ecran>
        <div>
          <p className="eyebrow">Ce mois-ci</p>
          <h1 className="mt-1 text-[28px] leading-tight">Ce qui <em>a marché</em></h1>
        </div>
        <Vide titre={<>Bientôt <em>ici</em></>} texte="Les vues, les j'aime et les abonnés gagnés de chacun de tes posts."
          action={<Link href="/idees" className="btn mt-2 max-w-64">Voir mes idées</Link>} />
      </Ecran>
    )}</Protege>
  );
}
