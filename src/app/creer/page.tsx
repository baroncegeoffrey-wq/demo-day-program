"use client";
// « Créer » : les idées gardées, à préparer. Chacune ouvre son storyboard (vidéo) ou sa composition (photo).

import { useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { lireAide } from "@/lib/aides";
import { jourLong } from "@/lib/format";

export default function PageCreer() {
  return <Protege>{() => <Creer />}</Protege>;
}

function Creer() {
  const [idees, setIdees] = useState<Idee[] | null>(null);

  useEffect(() => {
    supabase().from("idee").select("*").eq("statut", "gardee")
      .order("jour_prevu", { ascending: true, nullsFirst: false }).order("updated_at", { ascending: false })
      .then(({ data }) => setIdees((data ?? []) as Idee[]));
  }, []);

  return (
    <Ecran>
      <div>
        <p className="eyebrow">À préparer</p>
        <h1 className="mt-1 text-[28px] leading-tight">Tes posts <em>à créer</em></h1>
      </div>

      {idees === null && <Chargement />}
      {idees?.length === 0 && (
        <Vide titre={<>Rien <em>à préparer</em></>} texte="Garde une idée qui te plaît : on te prépare le plan de tournage."
          action={<Link href="/idees" className="btn mt-2 max-w-64">Voir mes idées <Icone nom="fleche" taille={18} /></Link>} />
      )}

      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {idees?.map((i) => {
          const pret = lireAide(i) !== null;
          const video = i.format === "reel";
          return (
            <li key={i.id}>
              <Link href={`/idees/${i.id}`} className="card flex items-center gap-3 !p-3 transition-colors hover:border-lagoon">
                <span className={`grid h-16 w-12 flex-none place-items-center rounded-xl ${video ? "bg-plum text-cream" : "bg-soft text-lagoon"}`}>
                  <Icone nom={video ? "camera" : "camera"} />
                </span>
                <span className="flex flex-1 flex-col gap-1">
                  <b className="font-titre text-base leading-tight">{i.titre}</b>
                  <span className="flex flex-wrap gap-1.5">
                    <span className="chip chip-o">{video ? "Vidéo" : "Photo"}</span>
                    {pret ? <span className="chip">{video ? "Storyboard prêt" : "Composition prête"}</span>
                      : <span className="chip chip-o">En préparation…</span>}
                  </span>
                  {i.jour_prevu && <span className="text-xs font-bold text-muted">Prévu {jourLong(i.jour_prevu)}</span>}
                </span>
                <Icone nom="droite" taille={18} />
              </Link>
            </li>
          );
        })}
      </ul>
    </Ecran>
  );
}
