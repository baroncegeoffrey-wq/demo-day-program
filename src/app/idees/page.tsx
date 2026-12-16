"use client";
// E2 Idées : les idées de la semaine, une carte à la fois, façon Reels.
//
//        ┌─────────────────┐
//        │ [couverture 9:16] │   ← un toucher : le Reel en plein écran, avec le son
//        │ TA VERSION        │
//        │ Mes mains tournent│   ← ce qu'on filme ; un toucher ouvre « Pourquoi on te la propose »
//        │ 1,1 M vues · @atelierterre
//        └──(✕)───────(♥)──┘   ← 2 cartes devinées derrière ; ✕ et ♥ chevauchent le bas de la carte
//
//   Semaine du 14 décembre               1 / 3 idées gardées
//   [lun][mar][MER][jeu][ven][sam][dim]   ← 7 cases au format Reel ; la miniature se pose sur le jour choisi
//
// ♥ garde l'idée, lance Gemini en arrière-plan (storyboard), puis demande « Quel jour ? » (étape Planifier).
// Une fois le rythme atteint, ♥ ne garde plus : « Ta semaine est pleine ».

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Feuille } from "@/components/ui/Feuille";
import { supabase, type Idee } from "@/lib/supabase";
import { chercherIdees, genererAide, lireAide } from "@/lib/aides";
import { nombre } from "@/lib/format";
import { Miniature } from "./ApercuIdee";
import { CarteSwipe } from "./CarteSwipe";

export default function PageIdees() {
  return <Protege>{() => <Idees />}</Protege>;
}

// « 33,4 k interactions chez @fabletics, 26,1 fois sa moyenne » → 26.1
function ratio(idee: Idee): number | null {
  const m = idee.pourquoi_proposee.match(/([\d]+(?:,\d+)?) fois sa moyenne/);
  return m ? parseFloat(m[1].replace(",", ".")) : null;
}
function enClair(idee: Idee): string {
  // Tri par Gemini : « Le vote fait commenter. 4 M vues chez @gymshark, 6,8 fois sa moyenne »
  const m = idee.pourquoi_proposee.match(/^(.*?\.)\s+([\d,]+\s*[kM]?\s*(?:vues|interactions) chez .*)$/);
  if (m) return `${m[1]} (${m[2]})`;
  const r = ratio(idee);
  const quoi = idee.format === "reel" ? "Ce Reel" : idee.format === "photo" ? "Cette photo" : "Ce carrousel";
  const chiffres = idee.nb_vues ? `${nombre(idee.nb_vues)} vues` : idee.nb_jaime ? `${nombre(idee.nb_jaime)} j'aime` : null;
  if (r) return `${quoi} a fait ${String(Math.round(r * 10) / 10).replace(".", ",")} fois mieux que d'habitude chez ${idee.compte_source}${chiffres ? ` (${chiffres})` : ""}. Le format accroche : on te le propose, adapté à ta marque.`;
  return idee.pourquoi_proposee;
}

// Les 7 jours de la semaine en cours (AAAA-MM-JJ, heure locale)
function semaine(): { cle: string; date: Date }[] {
  const l = new Date(); l.setHours(12, 0, 0, 0); l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, k) => {
    const d = new Date(l); d.setDate(l.getDate() + k);
    const z = (n: number) => String(n).padStart(2, "0");
    return { cle: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, date: d };
  });
}

type Etape = "preparation" | "a_filmer" | "en_cours" | "programme" | "publie";
interface Gardee { idee: Idee; etape: Etape }

// « 1,1 M vues · @gymshark »
function chiffres(idee: Idee): string {
  const vues = idee.nb_vues ? `${nombre(idee.nb_vues)} vues` : idee.nb_jaime ? `${nombre(idee.nb_jaime)} j'aime` : null;
  return [vues, idee.compte_source].filter(Boolean).join(" · ");
}

function Idees() {
  const [idees, setIdees] = useState<Idee[] | null>(null);
  const [total, setTotal] = useState(0);
  const [gardees, setGardees] = useState<Gardee[]>([]);
  const [rythme, setRythme] = useState(3);
  const [aPlanifier, setAPlanifier] = useState<Idee | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState(false);
  const [pourquoi, setPourquoi] = useState(false);
  const jours = useMemo(() => semaine(), []);

  // Les idées gardées de la semaine : prévues un jour de cette semaine, ou gardées cette semaine sans jour encore
  const lireGardees = useCallback(async (): Promise<Gardee[]> => {
    const sb = supabase();
    const [{ data: i }, { data: p }] = await Promise.all([
      sb.from("idee").select("*").eq("statut", "gardee"),
      sb.from("post").select("idee_id, statut"),
    ]);
    const cles = new Set(jours.map((j) => j.cle));
    const posts = new Map(((p ?? []) as { idee_id: string; statut: string }[]).map((x) => [x.idee_id, x.statut]));
    return ((i ?? []) as Idee[])
      .filter((x) => (x.jour_prevu ? cles.has(x.jour_prevu) : x.semaine === jours[0].cle))
      .map((idee) => {
        const post = posts.get(idee.id);
        const etape: Etape = post === "publie" ? "publie" : post === "programme" ? "programme" : post ? "en_cours" : lireAide(idee) ? "a_filmer" : "preparation";
        return { idee, etape };
      })
      .sort((a, b) => (a.idee.jour_prevu ?? "9").localeCompare(b.idee.jour_prevu ?? "9"));
  }, [jours]);

  useEffect(() => {
    const sb = supabase();
    sb.from("idee").select("*").eq("statut", "proposee").order("nb_vues", { ascending: false, nullsFirst: false })
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return; }
        // Les meilleurs d'abord : le plus grand « fois sa moyenne »
        const l = (data as Idee[]).sort((a, b) => (ratio(b) ?? 0) - (ratio(a) ?? 0));
        setIdees(l); setTotal(l.length);
      });
    sb.from("creatrice").select("posts_par_semaine").maybeSingle().then(({ data }) => setRythme(data?.posts_par_semaine ?? 3));
    lireGardees().then(setGardees);
  }, [lireGardees]);

  const pleine = gardees.length >= rythme;

  async function swiper(idee: Idee, statut: "gardee" | "ecartee") {
    if (statut === "gardee" && pleine) return; // la semaine est pleine : ♥ ne dépasse pas le rythme
    setIdees((l) => l?.filter((x) => x.id !== idee.id) ?? null);
    const { error } = await supabase().from("idee").update({ statut }).eq("id", idee.id);
    if (error) { setErreur(error.message); return; }
    if (statut === "gardee") {
      setGardees((g) => [...g, { idee: { ...idee, statut: "gardee" }, etape: "preparation" }]);
      setAPlanifier(idee); // étape « Planifier »
      genererAide(supabase(), idee.id)
        .then(() => lireGardees().then(setGardees))
        .catch((e) => console.warn("Aide non générée :", e.message));
    }
  }

  async function nouvellesIdees() {
    setRecherche(true); setErreur(null);
    try {
      await chercherIdees(supabase());
      const { data } = await supabase().from("idee").select("*").eq("statut", "proposee");
      const l = ((data ?? []) as Idee[]).sort((a, b) => (ratio(b) ?? 0) - (ratio(a) ?? 0));
      setIdees(l); setTotal(l.length);
      if (!l.length) setErreur("Rien de nouveau dans ta niche pour l'instant. Reviens lundi !");
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
    finally { setRecherche(false); }
  }

  async function planifier(jour: string | null) {
    const idee = aPlanifier;
    setAPlanifier(null);
    if (!idee || !jour) return;
    await supabase().from("idee").update({ jour_prevu: jour }).eq("id", idee.id);
    setGardees((g) => g.map((x) => (x.idee.id === idee.id ? { ...x, idee: { ...x.idee, jour_prevu: jour } } : x))
      .sort((a, b) => (a.idee.jour_prevu ?? "9").localeCompare(b.idee.jour_prevu ?? "9")));
  }

  const carte = idees?.[0];
  const rang = total - (idees?.length ?? 0) + 1;
  const joursPris = new Set(gardees.map((g) => g.idee.jour_prevu).filter(Boolean));
  const aujourdhui = jours.find((x) => x.date.toDateString() === new Date().toDateString())?.cle ?? jours[0].cle;
  const lundiLong = jours[0].date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

  return (
    <Ecran>
      <h1 className="text-[24px] leading-tight">Tes idées <em>de la semaine</em></h1>

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}
      {idees === null && !erreur && <Chargement texte="On cherche ce qui marche dans ta niche..." />}

      {idees && !carte && (
        <Vide titre={<>Tout est <em>swipé</em></>} texte="Tes nouvelles idées arrivent lundi. Tu peux aussi relancer la veille de ta niche maintenant."
          action={<div className="mt-2 flex w-full max-w-72 flex-col gap-2">
            <button className="btn" disabled={recherche} onClick={nouvellesIdees}>{recherche ? "On regarde ta niche…" : "✦ Chercher de nouvelles idées"}</button>
            <Link href="/creer" className="btn btn-ghost">Préparer mes posts</Link>
          </div>} />
      )}

      {/* La pile : la carte du dessus se swipe (← je passe, → je garde), 2 cartes derrière */}
      {carte && idees && (
        <CarteSwipe key={carte.id} idees={idees.slice(0, 3)} rang={rang} total={total} pleine={pleine}
          chiffres={chiffres} onAction={swiper} onPourquoi={() => setPourquoi(true)} />
      )}

      {/* Le calendrier de LA SEMAINE : 7 cases au format Reel, la miniature se pose sur le jour choisi */}
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[17px]">Semaine du <em>{lundiLong}</em></h2>
          {pleine
            ? <Link href="/creer" className="text-[13px] font-extrabold text-lagoon">Ta semaine est pleine ›</Link>
            : <span className="text-[13px] font-extrabold text-lagoon">{gardees.length} / {rythme} idées gardées</span>}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {jours.map((j) => {
            const duJour = gardees.filter((g) => g.idee.jour_prevu === j.cle);
            const estAujourdhui = j.cle === aujourdhui;
            const contenu = (
              <>
                <small className={`text-[10px] font-extrabold capitalize ${estAujourdhui ? "text-lagoon" : "text-muted"}`}>
                  {j.date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}
                </small>
                <span className={`relative grid aspect-[9/16] w-full place-items-center overflow-hidden rounded-lg ${estAujourdhui ? "border-2 border-lagoon bg-soft" : "border border-dashed border-line bg-paper"}`}>
                  {duJour[0]
                    ? <Miniature key={duJour[0].idee.id} idee={duJour[0].idee} className="apparait absolute inset-0 h-full w-full !rounded-none" />
                    : <b className={`font-titre text-sm ${estAujourdhui ? "text-lagoon" : "text-muted"}`}>{j.date.getDate()}</b>}
                  {duJour.length > 1 && <span className="absolute bottom-1 right-1 rounded-full bg-lagoon px-1 text-[9px] font-extrabold text-white">+{duJour.length - 1}</span>}
                </span>
              </>
            );
            return duJour[0]
              ? <Link key={j.cle} href={`/idees/${duJour[0].idee.id}`} aria-label={`${j.date.toLocaleDateString("fr-FR", { weekday: "long" })} : ${duJour[0].idee.titre}`} className="flex flex-col items-center gap-1">{contenu}</Link>
              : <div key={j.cle} className="flex flex-col items-center gap-1">{contenu}</div>;
          })}
        </div>
      </section>

      {/* « Pourquoi on te la propose » : s'ouvre en touchant le titre */}
      <Feuille ouverte={pourquoi && !!carte} onFermer={() => setPourquoi(false)} titre="Pourquoi on te la propose">
        {carte && <>
          <p className="m-0 font-titre text-lg leading-tight">{carte.titre}</p>
          <p className="insight m-0">{enClair(carte)}</p>
          {ratio(carte) && <p className="m-0 text-sm text-muted">×{Math.round(ratio(carte)!)} sa moyenne chez {carte.compte_source}.</p>}
        </>}
      </Feuille>

      {/* Étape « Planifier » juste après ♥ (correction P0 du prototype V1) */}
      <Feuille ouverte={aPlanifier !== null} onFermer={() => planifier(null)} titre="Gardée ! Quel jour tu la postes ?">
        <p className="m-0 text-sm text-muted">Pendant que tu choisis, Gemini prépare ton plan de tournage.</p>
        <div className="grid grid-cols-4 gap-2">
          {jours.map((j) => {
            const passe = j.cle < aujourdhui;
            const pris = joursPris.has(j.cle);
            return (
              <button key={j.cle} disabled={passe} onClick={() => planifier(j.cle)}
                className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border disabled:opacity-35 ${pris ? "border-lagoon bg-soft" : "border-line bg-paper"}`}>
                <small className="text-[11px] font-extrabold capitalize text-muted">{j.date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</small>
                <b className="font-titre text-xl">{j.date.getDate()}</b>
                {pris && <small className="text-[9px] font-extrabold text-lagoon">déjà 1 post</small>}
              </button>
            );
          })}
        </div>
        <button className="btn btn-ghost" onClick={() => planifier(null)}>Je choisirai plus tard</button>
      </Feuille>
    </Ecran>
  );
}
