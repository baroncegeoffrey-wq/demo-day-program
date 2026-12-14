"use client";
// E1 Accueil : les idées de la semaine et le prochain post (design du prototype V1).

import { useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, usePrenom } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { lundiCourt } from "@/lib/format";

export default function PageAccueil() {
  return <Protege>{() => <Accueil />}</Protege>;
}

interface ProchainPost { id: string; date_publication: string; statut: string; idee: { titre: string } | null }

function Accueil() {
  const prenom = usePrenom();
  const [aSwiper, setASwiper] = useState<number | null>(null);
  const [aPreparer, setAPreparer] = useState(0);
  const [prochain, setProchain] = useState<ProchainPost | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.from("idee").select("id", { count: "exact", head: true }).eq("statut", "proposee").then(({ count }) => setASwiper(count ?? 0));
    sb.from("idee").select("id", { count: "exact", head: true }).eq("statut", "gardee").then(({ count }) => setAPreparer(count ?? 0));
    sb.from("post").select("id, date_publication, statut, idee(titre)").neq("statut", "publie")
      .gte("date_publication", new Date().toISOString()).order("date_publication").limit(1).maybeSingle()
      .then(({ data }) => setProchain(data as unknown as ProchainPost | null));
  }, []);

  if (aSwiper === null) return <Ecran><Chargement /></Ecran>;

  const quand = prochain && new Date(prochain.date_publication);

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Semaine du {lundiCourt()}</p>
        <h1 className="mt-1 text-[32px] leading-[1.05]">
          Bonjour {prenom ?? ""},<em className="block text-[36px]">{aSwiper > 0 ? "tes idées sont prêtes" : "belle semaine"}</em>
        </h1>
      </div>

      <section className="rounded-2xl bg-plum p-5 text-cream">
        <p className="eyebrow !text-cream/70">Cette semaine</p>
        <p className="mt-1 font-serif text-[30px] italic leading-tight">
          {aSwiper > 0 ? `${aSwiper} idées tirées de ce qui marche dans ta niche` : "Tu as tout swipé"}
        </p>
        <Link href="/idees" className="btn mt-4 !bg-cream !text-plum">
          {aSwiper > 0 ? "Voir mes idées" : "Revoir mes idées"} <Icone nom="fleche" taille={18} />
        </Link>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link href="/creer" className="card flex flex-col gap-1">
          <span className="eyebrow">À préparer</span>
          <b className="font-titre text-[28px] leading-none">{aPreparer}</b>
          <span className="text-sm text-muted">post{aPreparer > 1 ? "s" : ""} gardé{aPreparer > 1 ? "s" : ""}</span>
        </Link>
        <Link href="/calendrier" className="card flex flex-col gap-1">
          <span className="eyebrow">Prochain post</span>
          {quand ? (
            <>
              <b className="font-titre text-[20px] capitalize leading-tight">{quand.toLocaleDateString("fr-FR", { weekday: "long" })}</b>
              <span className="text-sm text-muted">à {quand.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
            </>
          ) : <span className="text-sm text-muted">Rien de prévu</span>}
        </Link>
      </div>

      {prochain?.idee && (
        <Link href="/calendrier" className="card flex items-center gap-3">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-soft text-lagoon"><Icone nom="calendrier" /></span>
          <span className="flex-1">
            <b className="block font-titre leading-tight">{prochain.idee.titre}</b>
            <span className="text-sm text-muted">{prochain.statut === "programme" ? "Programmé, il partira tout seul" : "En brouillon"}</span>
          </span>
          <Icone nom="droite" taille={18} />
        </Link>
      )}
    </Ecran>
  );
}
