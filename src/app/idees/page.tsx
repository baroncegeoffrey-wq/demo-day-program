"use client";
// Les idées : une carte à la fois, à garder ou écarter (boutons en bas, sous le pouce).
// Garder une idée lance en arrière-plan la génération de son storyboard ou de sa composition.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { supabase, type Idee } from "@/lib/supabase";
import { genererAide } from "@/lib/aides";
import { ReelSource } from "@/components/aides/ReelSource";

// 420 → "420", 4 100 → "4,1 k", 88 000 → "88 k", 4 004 964 → "4 M"
const nombre = (n: number | null) => {
  if (n === null) return "?";
  const court = (x: number, unite: string) => `${x.toFixed(x >= 10 ? 0 : 1).replace(".0", "").replace(".", ",")} ${unite}`;
  if (n >= 1_000_000) return court(n / 1_000_000, "M");
  if (n >= 1_000) return court(n / 1_000, "k");
  return String(n);
};

function lireIdees(statut: "proposee" | "gardee") {
  return supabase().from("idee").select("*").eq("statut", statut)
    .order(statut === "proposee" ? "nb_vues" : "jour_prevu", { ascending: statut !== "proposee", nullsFirst: false });
}

export default function PageIdees() {
  return <Protege>{() => <Idees />}</Protege>;
}

function Idees() {
  const [onglet, setOnglet] = useState<"proposee" | "gardee">("proposee");
  const [idees, setIdees] = useState<Idee[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(() => {
    lireIdees(onglet).then(({ data, error }) => {
      if (error) setErreur(error.message); else setIdees(data as Idee[]);
    });
  }, [onglet]);

  useEffect(() => {
    lireIdees(onglet).then(({ data, error }) => {
      if (error) setErreur(error.message); else setIdees(data as Idee[]);
    });
  }, [onglet]);

  async function swiper(idee: Idee, statut: "gardee" | "ecartee") {
    setIdees((l) => l?.filter((x) => x.id !== idee.id) ?? null);
    const { error } = await supabase().from("idee").update({ statut }).eq("id", idee.id);
    if (error) { setErreur(error.message); charger(); return; }
    if (statut === "gardee") genererAide(supabase(), idee.id).catch((e) => console.warn("Aide non générée :", e.message));
  }

  const carte = idees?.[0];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 p-5">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Tes idées</h1>
        <button className="text-sm opacity-60" onClick={() => supabase().auth.signOut()}>Déconnexion</button>
      </header>

      <div className="flex gap-2 text-sm">
        {(["proposee", "gardee"] as const).map((o) => (
          <button key={o} onClick={() => { if (o !== onglet) { setIdees(null); setOnglet(o); } }}
            className={`rounded-full px-4 py-1.5 ${onglet === o ? "bg-black text-white dark:bg-white dark:text-black" : "bg-black/5 dark:bg-white/10"}`}>
            {o === "proposee" ? "À swiper" : "Gardées"}
          </button>
        ))}
      </div>

      {erreur && <p className="text-sm text-red-600">{erreur}</p>}
      {idees === null && <Chargement />}

      {onglet === "proposee" && idees && (
        carte ? (
          <>
            <article className="flex flex-1 flex-col gap-3 rounded-3xl border border-black/10 p-5 dark:border-white/15">
              <div className="flex items-center justify-between text-xs opacity-60">
                <span>{carte.compte_source} · {carte.format}</span>
                <span>{idees.length} à voir</span>
              </div>
              <h2 className="text-xl font-semibold leading-tight">{carte.titre}</h2>
              <p className="text-sm opacity-80">{carte.pourquoi_proposee}</p>
              {/* Le vrai post, avec le lecteur officiel d'Instagram (key : on le recharge à chaque carte).
                  Hauteur limitée : on garde la vidéo, on coupe le bas (commentaires). */}
              <div className="max-h-[52dvh] overflow-hidden rounded-2xl bg-black/5 dark:bg-white/5">
                <ReelSource key={carte.id} url={carte.url_post} />
              </div>
              <div className="flex gap-4 text-sm opacity-70">
                <span>{nombre(carte.nb_vues)} vues</span><span>{nombre(carte.nb_jaime)} j&apos;aime</span>
                {carte.ambiance && <span>{carte.ambiance}</span>}
              </div>
            </article>
            <nav className="sticky bottom-0 z-10 -mx-5 grid grid-cols-2 gap-3 bg-white/90 px-5 pb-4 pt-3 backdrop-blur dark:bg-[#0a0a0a]/90">
              <button onClick={() => swiper(carte, "ecartee")} className="h-14 rounded-2xl border border-black/20 text-base dark:border-white/25">Écarter</button>
              <button onClick={() => swiper(carte, "gardee")} className="h-14 rounded-2xl bg-black text-base font-medium text-white dark:bg-white dark:text-black">Garder</button>
            </nav>
          </>
        ) : <p className="py-16 text-center opacity-60">Tu as tout swipé. Nouvelles idées lundi.</p>
      )}

      {onglet === "gardee" && idees && (
        idees.length ? (
          <ul className="flex flex-col gap-2">
            {idees.map((i) => (
              <li key={i.id}>
                <Link href={`/idees/${i.id}`} className="flex items-center justify-between rounded-2xl border border-black/10 p-4 dark:border-white/15">
                  <span>
                    <span className="block font-medium">{i.titre}</span>
                    <span className="text-xs opacity-60">{i.format}{i.jour_prevu ? ` · prévu le ${new Date(i.jour_prevu).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}` : ""}</span>
                  </span>
                  <span className="text-xl opacity-40">›</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="py-16 text-center opacity-60">Aucune idée gardée pour l&apos;instant.</p>
      )}
    </main>
  );
}
