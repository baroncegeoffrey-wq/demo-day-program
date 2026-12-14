"use client";
// E2 Idées : les idées de la semaine, une carte à la fois (design du prototype V1).
// ✕ pour passer, ♥ pour garder (boutons en bas, sous le pouce). Garder lance en arrière-plan
// la génération du storyboard ou de la composition. Les idées gardées sont dans « Créer ».

import { useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { ReelSource } from "@/components/aides/ReelSource";
import { supabase, type Idee } from "@/lib/supabase";
import { genererAide } from "@/lib/aides";
import { lundiCourt, nombre } from "@/lib/format";

export default function PageIdees() {
  return <Protege>{() => <Idees />}</Protege>;
}

function Idees() {
  const [idees, setIdees] = useState<Idee[] | null>(null);
  const [total, setTotal] = useState(0);
  const [gardees, setGardees] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.from("idee").select("*").eq("statut", "proposee").order("nb_vues", { ascending: false, nullsFirst: false })
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return; }
        setIdees(data as Idee[]);
        setTotal(data.length);
      });
    sb.from("idee").select("id", { count: "exact", head: true }).eq("statut", "gardee")
      .then(({ count }) => setGardees(count ?? 0));
  }, []);

  async function swiper(idee: Idee, statut: "gardee" | "ecartee") {
    setIdees((l) => l?.filter((x) => x.id !== idee.id) ?? null);
    if (statut === "gardee") setGardees((n) => n + 1);
    const { error } = await supabase().from("idee").update({ statut }).eq("id", idee.id);
    if (error) { setErreur(error.message); return; }
    if (statut === "gardee") genererAide(supabase(), idee.id).catch((e) => console.warn("Aide non générée :", e.message));
  }

  const carte = idees?.[0];
  const rang = total - (idees?.length ?? 0) + 1;

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Semaine du {lundiCourt()} · {gardees} gardée{gardees > 1 ? "s" : ""}</p>
        <h1 className="mt-1 text-[28px] leading-tight">Tes idées <em>de la semaine</em></h1>
      </div>

      {erreur && <p className="insight !border-plum">{erreur}</p>}
      {idees === null && !erreur && <Chargement texte="On cherche ce qui marche dans ta niche..." />}

      {idees && !carte && (
        <Vide titre={<>Tout est <em>swipé</em></>} texte="Tes nouvelles idées arrivent lundi. En attendant, prépare celles que tu as gardées."
          action={<Link href="/creer" className="btn mt-2 max-w-64">Préparer mes posts <Icone nom="fleche" taille={18} /></Link>} />
      )}

      {carte && (
        <article key={carte.id} className="apparait flex flex-col gap-3">
          <div className="cadre-reel">
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="chip chip-sombre">{carte.format === "reel" ? "Reel" : carte.format === "photo" ? "Photo" : "Carrousel"} · {carte.compte_source}</span>
              <span className="chip chip-sombre">Idée {rang} sur {total}</span>
            </div>
            {/* Le vrai post, avec le lecteur d'Instagram. Hauteur limitée : on garde la vidéo, on coupe les commentaires. */}
            <div className="max-h-[42dvh] overflow-hidden bg-white">
              <ReelSource url={carte.url_post} />
            </div>
          </div>

          <h2 className="text-[22px] leading-tight">{carte.titre}</h2>
          <p className="insight m-0"><b>Pourquoi on te la propose :</b> {carte.pourquoi_proposee}</p>
          <div className="flex flex-wrap gap-1.5">
            {carte.nb_vues !== null && <span className="chip chip-o">{nombre(carte.nb_vues)} vues</span>}
            {carte.nb_jaime !== null && <span className="chip chip-o">{nombre(carte.nb_jaime)} j&apos;aime</span>}
            {carte.ambiance && <span className="chip chip-o">{carte.ambiance}</span>}
          </div>

          {/* Les actions, sous le pouce, au-dessus de la barre du bas */}
          <div className="sticky bottom-24 z-20 -mx-5 flex items-center justify-center gap-5 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-4">
            <button className="rond" aria-label="Passer cette idée" onClick={() => swiper(carte, "ecartee")}><Icone nom="croix" /></button>
            <p className="m-0 max-w-32 text-center text-xs leading-tight text-muted">Garde ce qui te ressemble, passe le reste</p>
            <button className="rond rond-lagon" aria-label="Garder cette idée" onClick={() => swiper(carte, "gardee")}><Icone nom="coeur" plein /></button>
          </div>
        </article>
      )}
    </Ecran>
  );
}
