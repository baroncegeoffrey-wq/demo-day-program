"use client";
// E1 Accueil (design du prototype V1) : où en est Léa, et SA prochaine action.
//
//   Bonjour Léa, tes idées sont prêtes
//   [Ta prochaine action]  ← calculée : filmer le post de demain, finir un post, swiper, ou chercher des idées
//   Cette semaine : 6 idées tirées de ce qui marche dans ta niche  [Voir mes idées]
//   À préparer : 3   |   Prochain post : jeudi 18:00

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, usePrenom } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { chercherIdees, lireAide, titreIdee } from "@/lib/aides";
import { lundiCourt } from "@/lib/format";

export default function PageAccueil() {
  return <Protege>{() => <Accueil />}</Protege>;
}

interface PostCourt { id: string; idee_id: string; date_publication: string; statut: string; idee: { titre: string } | null }
interface Action { surtitre: string; titre: string; texte: string; bouton: string; lien: string }

function jourDe(date: string): string {
  return new Date(date.length === 10 ? `${date}T12:00:00` : date).toLocaleDateString("fr-FR", { weekday: "long" });
}

function Accueil() {
  const prenom = usePrenom();
  const router = useRouter();
  const [aSwiper, setASwiper] = useState<number | null>(null);
  const [gardees, setGardees] = useState<Idee[]>([]);
  const [posts, setPosts] = useState<PostCourt[]>([]);
  const [ideesAvecPost, setIdeesAvecPost] = useState<Set<string>>(new Set());
  const [recherche, setRecherche] = useState<"non" | "en_cours" | string>("non");

  const charger = useCallback(async () => {
    const sb = supabase();
    // Nouvelle créatrice sans niche : on commence par « Trouve ma niche »
    const { data: univers } = await sb.from("univers_marque").select("comptes_reference").maybeSingle();
    if (!univers || !(univers.comptes_reference ?? []).length) { router.replace("/niche"); return; }
    const [{ count }, { data: g }, { data: p }, { data: tous }] = await Promise.all([
      sb.from("idee").select("id", { count: "exact", head: true }).eq("statut", "proposee"),
      sb.from("idee").select("*").eq("statut", "gardee"),
      sb.from("post").select("id, idee_id, date_publication, statut, idee(titre)").neq("statut", "publie")
        .gte("date_publication", new Date(Date.now() - 86_400_000).toISOString()).order("date_publication"),
      sb.from("post").select("idee_id"),
    ]);
    setIdeesAvecPost(new Set((tous ?? []).map((x) => x.idee_id as string)));
    setASwiper(count ?? 0);
    setGardees((g ?? []) as Idee[]);
    setPosts((p ?? []) as unknown as PostCourt[]);
  }, [router]);

  useEffect(() => { const t = setTimeout(charger, 0); return () => clearTimeout(t); }, [charger]);

  async function nouvellesIdees() {
    setRecherche("en_cours");
    try {
      const r = await chercherIdees(supabase());
      setRecherche(r.idees_creees > 0 ? `${r.idees_creees} nouvelles idées trouvées dans ta niche` : "Rien de nouveau dans ta niche pour l'instant");
      charger();
    } catch (e) {
      setRecherche(e instanceof Error ? e.message : String(e));
    }
  }

  if (aSwiper === null) return <Ecran><Chargement /></Ecran>;

  // La prochaine action, dans l'ordre d'urgence
  // À filmer : gardée, avec un jour, pas encore de post, et le jour n'est pas passé
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const aFilmer = gardees
    .filter((i) => i.jour_prevu && i.jour_prevu >= aujourdhui && !ideesAvecPost.has(i.id))
    .sort((a, b) => (a.jour_prevu! < b.jour_prevu! ? -1 : 1))[0];
  const brouillon = posts.find((p) => p.statut === "brouillon");
  const prochain = posts.find((p) => p.statut === "programme");
  const action: Action | null = aFilmer
    ? {
        surtitre: `Pour ${jourDe(aFilmer.jour_prevu!)}`, titre: titreIdee(aFilmer),
        texte: lireAide(aFilmer) ? "Ton plan de tournage est prêt. Filme les plans un par un, c'est 10 minutes." : "Gemini prépare ton plan de tournage. Ouvre-le dans une minute.",
        bouton: lireAide(aFilmer) ? "Filmer maintenant" : "Voir mon plan de tournage", lien: `/idees/${aFilmer.id}`,
      }
    : brouillon
      ? { surtitre: "Presque fini", titre: brouillon.idee?.titre ?? "Ton post", texte: "Tes clips sont là. Relis la légende et programme-le.", bouton: "Finir mon post", lien: `/posts/${brouillon.id}` }
      : gardees.some((i) => !i.jour_prevu && !ideesAvecPost.has(i.id))
        ? { surtitre: "À planifier", titre: `${gardees.filter((i) => !i.jour_prevu && !ideesAvecPost.has(i.id)).length} idée(s) sans jour`, texte: "Choisis quand tu les postes : ta semaine se remplit toute seule.", bouton: "Planifier ma semaine", lien: "/calendrier" }
        : aSwiper > 0
          ? { surtitre: "À choisir", titre: `${aSwiper} idées t'attendent`, texte: "Garde celles qui te ressemblent : on te prépare le plan de tournage.", bouton: "Voir mes idées", lien: "/idees" }
          : null;

  const quand = prochain && new Date(prochain.date_publication);

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Semaine du {lundiCourt()}</p>
        <h1 className="mt-1 text-[32px] leading-[1.05]">
          Bonjour {prenom ?? ""},<em className="block text-[36px]">{action ? "on avance ?" : "tout est prêt"}</em>
        </h1>
      </div>

      {action ? (
        <section className="rounded-2xl bg-plum p-5 text-cream">
          <p className="eyebrow !text-cream/70">Ta prochaine action · {action.surtitre}</p>
          <p className="mt-1 font-serif text-[28px] italic leading-tight">{action.titre}</p>
          <p className="mt-1 text-sm text-cream/80">{action.texte}</p>
          <Link href={action.lien} className="btn mt-4 !bg-cream !text-plum">{action.bouton} <Icone nom="fleche" taille={18} /></Link>
        </section>
      ) : (
        <section className="rounded-2xl bg-plum p-5 text-cream">
          <p className="eyebrow !text-cream/70">Cette semaine</p>
          <p className="mt-1 font-serif text-[28px] italic leading-tight">Tes posts sont programmés. Profite.</p>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link href="/idees" className="card flex flex-col gap-1">
          <span className="eyebrow">Idées à swiper</span>
          <b className="font-titre text-[28px] leading-none">{aSwiper}</b>
          <span className="text-sm text-muted">tirées de ta niche</span>
        </Link>
        <Link href={prochain ? `/posts/${prochain.id}` : "/calendrier"} className="card flex flex-col gap-1">
          <span className="eyebrow">Prochain post</span>
          {quand ? (
            <>
              <b className="font-titre text-[20px] capitalize leading-tight">{quand.toLocaleDateString("fr-FR", { weekday: "long" })}</b>
              <span className="text-sm text-muted">à {quand.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
            </>
          ) : <span className="text-sm text-muted">Rien de programmé</span>}
        </Link>
      </div>

      {/* Automatisation : d'habitude lancée chaque lundi par Make, ici à la demande */}
      <section className="card flex flex-col gap-2">
        <span className="eyebrow !text-lagoon">✦ Ta veille automatique</span>
        <p className="m-0 text-sm text-muted">Chaque lundi, on regarde les comptes de ta niche et on garde les posts qui font mieux que d&apos;habitude.</p>
        <button className="btn btn-ghost" disabled={recherche === "en_cours"} onClick={nouvellesIdees}>
          {recherche === "en_cours" ? "On regarde ta niche…" : "Chercher de nouvelles idées maintenant"}
        </button>
        {recherche !== "non" && recherche !== "en_cours" && <p className="m-0 text-sm font-bold text-lagoon">{recherche}</p>}
      </section>
    </Ecran>
  );
}
