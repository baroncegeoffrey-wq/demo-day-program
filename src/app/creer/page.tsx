"use client";
// « Créer » : la to-do des contenus (prototype V1). Chaque idée gardée, avec où elle en est :
//   À filmer ou À photographier (plan prêt) → En cours (des clips, pas programmé) → Programmé → Publié.
// Un toucher ouvre la bonne étape : le storyboard, ou l'écran Post.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { lireAide, titreIdee } from "@/lib/aides";

export default function PageCreer() {
  return <Protege>{() => <Creer />}</Protege>;
}

interface PostCourt { id: string; idee_id: string; statut: "brouillon" | "programme" | "publie"; date_publication: string }
type Etape = "preparation" | "a_filmer" | "en_cours" | "programme" | "publie";

const ETAPE: Record<Etape, { label: string; classe: string; ordre: number }> = {
  a_filmer: { label: "À filmer", classe: "bg-lagoon text-white", ordre: 0 },
  en_cours: { label: "En cours", classe: "bg-soft text-lagoon", ordre: 1 },
  preparation: { label: "Plan en préparation…", classe: "border border-line text-muted", ordre: 2 },
  programme: { label: "Programmé", classe: "bg-plum text-cream", ordre: 3 },
  publie: { label: "Publié", classe: "border border-line text-plum", ordre: 4 },
};

function Creer() {
  const [lignes, setLignes] = useState<{ idee: Idee; post: PostCourt | null; etape: Etape }[] | null>(null);

  useEffect(() => {
    const sb = supabase();
    Promise.all([
      sb.from("idee").select("*").eq("statut", "gardee"),
      sb.from("post").select("id, idee_id, statut, date_publication"),
    ]).then(([{ data: i }, { data: p }]) => {
      const posts = new Map(((p ?? []) as PostCourt[]).map((x) => [x.idee_id, x]));
      const l = ((i ?? []) as Idee[]).map((idee) => {
        const post = posts.get(idee.id) ?? null;
        const etape: Etape = post?.statut === "publie" ? "publie" : post?.statut === "programme" ? "programme"
          : post ? "en_cours" : lireAide(idee) ? "a_filmer" : "preparation";
        return { idee, post, etape };
      });
      l.sort((a, b) => ETAPE[a.etape].ordre - ETAPE[b.etape].ordre || (a.idee.jour_prevu ?? "9").localeCompare(b.idee.jour_prevu ?? "9"));
      setLignes(l);
    });
  }, []);

  const quand = (x: { idee: Idee; post: PostCourt | null }) => {
    const d = x.post ? new Date(x.post.date_publication) : x.idee.jour_prevu ? new Date(`${x.idee.jour_prevu}T12:00:00`) : null;
    return d ? d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" }) : null;
  };

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Ta to-do contenu</p>
        <h1 className="mt-1 text-[28px] leading-tight">Tes posts <em>à créer</em></h1>
      </div>

      {lignes === null && <Chargement />}
      {lignes?.length === 0 && (
        <Vide titre={<>Rien <em>à préparer</em></>} texte="Garde une idée qui te plaît : on te prépare le plan de tournage."
          action={<Link href="/idees" className="btn mt-2 max-w-64">Voir mes idées <Icone nom="fleche" taille={18} /></Link>} />
      )}

      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {lignes?.map((x) => {
          const video = x.idee.format === "reel";
          const lien = x.post && x.etape !== "en_cours" ? `/posts/${x.post.id}` : `/idees/${x.idee.id}`;
          const fini = x.etape === "programme" || x.etape === "publie";
          return (
            <li key={x.idee.id}>
              <Link href={lien} className={`card flex items-center gap-3 !p-3 transition-colors hover:border-lagoon ${fini ? "opacity-75" : ""}`}>
                <span className={`grid h-16 w-12 flex-none place-items-center rounded-xl ${fini ? "bg-soft text-lagoon" : video ? "bg-plum text-cream" : "bg-soft text-lagoon"}`}>
                  <Icone nom={fini ? "coche" : "camera"} />
                </span>
                <span className="flex flex-1 flex-col gap-1">
                  <b className="font-titre text-base leading-tight">{titreIdee(x.idee)}</b>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className={`chip !text-[11px] ${ETAPE[x.etape].classe}`}>{x.etape === "a_filmer" && !video ? "À photographier" : ETAPE[x.etape].label}</span>
                    <span className="chip chip-o !text-[11px]">{video ? "Vidéo" : "Photo"}</span>
                  </span>
                  {quand(x) && <span className="text-xs font-bold text-muted first-letter:uppercase">{quand(x)}</span>}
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
