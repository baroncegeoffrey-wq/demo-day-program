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
// Une fois le rythme atteint, la pile laisse la place à « Ta semaine est pleine ! » (et « Recommencer mon choix »).
// Toucher une idée de la semaine ouvre un panneau : changer de jour, ou la retirer (statut « ecartee »).
// On ne touche qu'à la table idee : une idée qui a déjà un post daté se change depuis Créer ou le calendrier (voir droits()).
// Une idée gardée sans jour s'affiche sous la semaine, avec « Jour à choisir ».

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import { supabase, type Idee } from "@/lib/supabase";
import { chercherIdees, genererAide, lireAide, titreIdee } from "@/lib/aides";
import { jourLong, nombre } from "@/lib/format";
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
// Le message de Gemini saturé est long (4 lignes) : on le dit en 2 lignes pour garder la semaine à l'écran
function messageCourt(e: string): string {
  return /IA qui trie/.test(e) ? "Program n'arrive pas à trier les idées en ce moment. Tes idées sont gardées : réessaie dans quelques minutes." : e;
}

interface Gardee { idee: Idee; etape: Etape; datePost: string | null; postId: string | null }

// Ce qu'on peut faire d'ici sur une idée de la semaine. On ne touche qu'à idee, jamais aux posts ni aux médias :
// - sans post : changer de jour et retirer ;
// - post brouillon SANS date et idée sans jour : on peut lui donner un jour (idee.jour_prevu seulement), pas la retirer ;
// - post brouillon daté, programmé ou publié : rien d'ici, un message dit où le changer.
function droits(g: Gardee): { changer: boolean; retirer: boolean; message: string | null } {
  if (g.etape === "publie") return { changer: false, retirer: false, message: "Ce post est déjà publié : il reste dans ta semaine." };
  if (g.etape === "programme") return { changer: false, retirer: false, message: "Ce post est déjà programmé : déprogramme-le d'abord depuis le calendrier." };
  if (g.etape === "en_cours") {
    if (!g.idee.jour_prevu && !g.datePost)
      return { changer: true, retirer: false, message: "Tu as déjà filmé des plans pour cette idée : elle reste dans ta semaine. Choisis-lui un jour." };
    const quand = g.datePost ? jourLong(g.datePost) : jourLong(`${g.idee.jour_prevu}T12:00:00`);
    return { changer: false, retirer: false, message: `Prévu le ${quand} (date de ton brouillon). Pour changer, va dans Créer.` };
  }
  return { changer: true, retirer: true, message: null };
}
// « 2026-12-16T17:00:00Z » → « 2026-12-16 » (le jour sur le téléphone)
function cleDuJour(iso: string): string {
  const d = new Date(iso), z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
const trierParJour = (l: Gardee[]) => [...l].sort((a, b) => (a.idee.jour_prevu ?? "9").localeCompare(b.idee.jour_prevu ?? "9"));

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
  const [choix, setChoix] = useState<{ liste: Gardee[]; i: number } | null>(null); // le panneau d'une idée de la semaine
  const [aConfirmer, setAConfirmer] = useState(false);     // « Recommencer mon choix »
  const [vientDeRemplir, setVientDeRemplir] = useState(false);
  const [toast, setToast] = useState(false);               // « Ta semaine est pleine ! » au remplissage
  const jours = useMemo(() => semaine(), []);

  // Les idées gardées de la semaine : prévues un jour de cette semaine, ou gardées cette semaine sans jour encore
  const lireGardees = useCallback(async (): Promise<Gardee[]> => {
    const sb = supabase();
    const [{ data: i }, { data: p }] = await Promise.all([
      sb.from("idee").select("*").eq("statut", "gardee"),
      sb.from("post").select("id, idee_id, statut, date_publication"),
    ]);
    const cles = new Set(jours.map((j) => j.cle));
    const lignes = (p ?? []) as { id: string; idee_id: string; statut: string; date_publication: string | null }[];
    const posts = new Map(lignes.map((x) => [x.idee_id, x.statut]));
    const dates = new Map(lignes.map((x) => [x.idee_id, x.date_publication]));
    const ids = new Map(lignes.map((x) => [x.idee_id, x.id]));
    // Une idée sans jour dont le brouillon a déjà une date : elle prend le jour de cette date (on ne touche pas au post).
    // Une fois le jour écrit, elle n'est plus « sans jour » : ça ne se fait qu'une fois par idée.
    // Exemple : « Le cadeau ultime pour maman », gardée le 15/12, brouillon daté du 16/12 → jour_prevu = 2026-12-16.
    const aCaler = ((i ?? []) as Idee[]).filter((x) => !x.jour_prevu && posts.get(x.id) === "brouillon" && dates.get(x.id));
    await Promise.all(aCaler.map(async (x) => {
      const jour = cleDuJour(dates.get(x.id)!);
      const { error } = await sb.from("idee").update({ jour_prevu: jour }).eq("id", x.id);
      if (!error) x.jour_prevu = jour;
    }));
    return ((i ?? []) as Idee[])
      .filter((x) => (x.jour_prevu ? cles.has(x.jour_prevu) : x.semaine === jours[0].cle))
      .map((idee) => {
        const post = posts.get(idee.id);
        const etape: Etape = post === "publie" ? "publie" : post === "programme" ? "programme" : post ? "en_cours" : lireAide(idee) ? "a_filmer" : "preparation";
        return { idee, etape, datePost: dates.get(idee.id) ?? null, postId: ids.get(idee.id) ?? null };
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
      if (gardees.length + 1 >= rythme) setVientDeRemplir(true); // la dernière place : message après le choix du jour
      setGardees((g) => [...g, { idee: { ...idee, statut: "gardee" }, etape: "preparation", datePost: null, postId: null }]);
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

  // ♥ donne toujours un jour : fermer le choix sans toucher de jour pose l'idée sur le premier jour libre
  async function planifier(choisi: string | null) {
    const idee = aPlanifier;
    const jour = choisi ?? jours.map((j) => j.cle).find((c) => c >= aujourdhui && !joursPris.has(c)) ?? aujourdhui;
    setAPlanifier(null);
    if (vientDeRemplir) { setVientDeRemplir(false); setToast(true); setTimeout(() => setToast(false), 1800); }
    if (!idee || !jour) return;
    await supabase().from("idee").update({ jour_prevu: jour }).eq("id", idee.id);
    setGardees((g) => trierParJour(g.map((x) => (x.idee.id === idee.id ? { ...x, idee: { ...x.idee, jour_prevu: jour } } : x))));
  }

  // Panneau : changer le jour d'une idée de la semaine
  async function changerJour(idee: Idee, jour: string) {
    const { error } = await supabase().from("idee").update({ jour_prevu: jour }).eq("id", idee.id);
    if (error) { setErreur(error.message); return; }
    setGardees((g) => trierParJour(g.map((x) => (x.idee.id === idee.id ? { ...x, idee: { ...x.idee, jour_prevu: jour } } : x))));
    setChoix(null);
  }

  // Retirer de la semaine : l'idée passe en « ecartee », sans jour. La place se libère et ♥ se débloque.
  async function retirer(ids: string[]) {
    if (!ids.length) return;
    const { error } = await supabase().from("idee").update({ statut: "ecartee", jour_prevu: null }).in("id", ids);
    if (error) { setErreur(error.message); return; }
    setGardees((g) => g.filter((x) => !ids.includes(x.idee.id)));
  }

  const carte = idees?.[0];
  const rang = total - (idees?.length ?? 0) + 1;
  const joursPris = new Set(gardees.map((g) => g.idee.jour_prevu).filter(Boolean));
  const aujourdhui = jours.find((x) => x.date.toDateString() === new Date().toDateString())?.cle ?? jours[0].cle;
  const lundiLong = jours[0].date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const vuePleine = pleine && !aPlanifier && !toast; // l'écran « Ta semaine est pleine ! » remplace la pile
  const sansJour = gardees.filter((g) => !g.idee.jour_prevu);
  const libres = gardees.filter((g) => droits(g).retirer); // ce que « Recommencer mon choix » peut retirer
  const g = choix ? choix.liste[choix.i] : null;
  const d = g ? droits(g) : null;

  return (
    <Ecran>
      <h1 className="text-[24px] leading-tight">Tes idées <em>de la semaine</em></h1>

      {/* Message court sur 2 lignes au plus, refermable : la semaine reste visible au-dessus de la barre du bas */}
      {erreur && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-plum/20 bg-plum/5 py-1.5 pl-3 pr-1 text-[13px] leading-snug">
          <p className="m-0 line-clamp-2 flex-1 py-1" title={erreur}>{messageCourt(erreur)}</p>
          <button type="button" onClick={() => setErreur(null)} aria-label="Fermer le message" className="grid h-8 w-8 flex-none place-items-center text-muted">✕</button>
        </div>
      )}
      {idees === null && !erreur && <Chargement texte="On cherche ce qui marche dans ta niche..." />}

      {/* Semaine pleine : plus de pile ni de ✕ / ♥ */}
      {vuePleine && (
        <section className="apparait flex flex-col items-center gap-2 pt-2 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full border-[1.5px] border-lagoon bg-soft text-lagoon"><Icone nom="coche" taille={30} /></span>
          <p className="eyebrow !text-lagoon">C&apos;est complet</p>
          <h2 className="text-[30px] leading-tight">Ta semaine est <em className="text-lagoon">pleine !</em></h2>
          <p className="m-0 max-w-80 text-[15px] text-muted">
            Tu ne peux plus choisir d&apos;idées : {rythme} par semaine, c&apos;est le rythme que tu as choisi. Touche une idée de ta semaine pour la changer de jour ou la retirer.
          </p>
        </section>
      )}

      {!vuePleine && idees && !carte && (
        <Vide titre={<>Tout est <em>swipé</em></>} texte="Tes nouvelles idées arrivent lundi. Tu peux aussi relancer la veille de ta niche maintenant."
          action={<div className="mt-2 flex w-full max-w-72 flex-col gap-2">
            <button className="btn" disabled={recherche} onClick={nouvellesIdees}>{recherche ? "On regarde ta niche…" : "✦ Chercher de nouvelles idées"}</button>
            <Link href="/creer" className="btn btn-ghost">Préparer mes posts</Link>
          </div>} />
      )}

      {/* La pile : la carte du dessus se swipe (← je passe, → je garde), 2 cartes derrière */}
      {!vuePleine && carte && idees && (
        <CarteSwipe key={carte.id} idees={idees.slice(0, 3)} rang={rang} total={total} pleine={pleine}
          chiffres={chiffres} onAction={swiper} onPourquoi={() => setPourquoi(true)} />
      )}

      {/* Le calendrier de LA SEMAINE : 7 cases au format Reel, la miniature se pose sur le jour choisi */}
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[17px]">Semaine du <em>{lundiLong}</em></h2>
          {pleine && !vuePleine
            ? <Link href="/creer" className="text-[13px] font-extrabold text-lagoon">Ta semaine est pleine ›</Link>
            : <span className="text-[13px] font-extrabold text-lagoon">{gardees.length} / {rythme} idées gardées</span>}
        </div>
        <div className={`grid grid-cols-7 ${vuePleine ? "gap-2" : "gap-1.5"}`}>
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
              ? <button key={j.cle} type="button" onClick={() => setChoix({ liste: duJour, i: 0 })}
                  aria-label={`${j.date.toLocaleDateString("fr-FR", { weekday: "long" })} : ${titreIdee(duJour[0].idee)}`} className="flex flex-col items-center gap-1">{contenu}</button>
              : <div key={j.cle} className="flex flex-col items-center gap-1">{contenu}</div>;
          })}
        </div>

        {/* Les idées gardées sans jour : elles comptent, donc elles se voient */}
        {sansJour.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {sansJour.map((x) => (
              <li key={x.idee.id}>
                <button type="button" onClick={() => setChoix({ liste: [x], i: 0 })}
                  className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-lagoon bg-paper p-1.5 pr-3 text-left">
                  <Miniature idee={x.idee} className="h-14 w-8" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-[14px]">{titreIdee(x.idee)}</b>
                    <span className="text-[12px] font-extrabold text-lagoon">Jour à choisir ›</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {vuePleine && (
        <div className="flex flex-col gap-1">
          <Link href="/calendrier" className="btn">Voir ma semaine <Icone nom="fleche" taille={18} /></Link>
          <button type="button" className="lien self-center py-3 text-sm" onClick={() => setAConfirmer(true)}>Recommencer mon choix</button>
        </div>
      )}

      {/* Au remplissage : un petit message, puis l'écran « pleine » */}
      {toast && (
        <div role="status" className="apparait fixed inset-x-0 top-1/3 z-40 mx-auto flex w-max items-center gap-2 rounded-full bg-plum px-5 py-3 font-titre text-[17px] text-cream shadow-lg">
          <Icone nom="coche" taille={20} /> Ta semaine est pleine !
        </div>
      )}

      {/* Une idée de la semaine : changer de jour ou la retirer */}
      <Feuille ouverte={!!g} onFermer={() => setChoix(null)} titre="Ton idée de la semaine">
        {g && choix && <>
          {choix.liste.length > 1 && (
            <div className="flex gap-2">
              {choix.liste.map((x, k) => (
                <button key={x.idee.id} type="button" aria-label={titreIdee(x.idee)} onClick={() => setChoix({ liste: choix.liste, i: k })}
                  className={`rounded-lg p-0.5 ${k === choix.i ? "ring-2 ring-lagoon" : "opacity-60"}`}>
                  <Miniature idee={x.idee} className="h-12 w-7" />
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-3">
            <Miniature idee={g.idee} className="h-24 w-[54px]" />
            <div className="flex min-w-0 flex-col gap-1">
              <b className="line-clamp-3 font-titre text-lg leading-tight">{titreIdee(g.idee)}</b>
              <span className="text-sm font-bold capitalize text-muted">{g.idee.jour_prevu ? jourLong(`${g.idee.jour_prevu}T12:00:00`) : "Jour à choisir"}</span>
              <Link href={`/idees/${g.idee.id}`} className="lien self-start text-sm">Ouvrir le guide ›</Link>
            </div>
          </div>
          {d?.message && <p className="insight m-0">{d.message}</p>}
          {d?.changer && (
            <>
              <p className="eyebrow m-0">{g.idee.jour_prevu ? "Changer de jour" : "Choisis un jour"}</p>
              <div className="grid grid-cols-7 gap-1">
                {jours.map((j) => {
                  const actuel = j.cle === g.idee.jour_prevu;
                  return (
                    <button key={j.cle} type="button" disabled={j.cle < aujourdhui || actuel} onClick={() => changerJour(g.idee, j.cle)}
                      className={`flex min-h-14 flex-col items-center justify-center rounded-xl border disabled:opacity-40 ${actuel ? "border-lagoon bg-soft !opacity-100" : "border-line bg-paper"}`}>
                      <small className="text-[10px] font-extrabold capitalize text-muted">{j.date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</small>
                      <b className="font-titre text-base">{j.date.getDate()}</b>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {d?.retirer && <button type="button" className="btn btn-ghost" onClick={() => retirer([g.idee.id]).then(() => setChoix(null))}>Retirer de ma semaine</button>}
          {d && !d.changer && g.etape !== "publie" && (
            <Link href={g.etape === "en_cours" ? (g.postId ? `/posts/${g.postId}` : "/creer") : "/calendrier"} className="btn btn-ghost">
              {g.etape === "en_cours" ? "Aller dans Créer" : "Aller au calendrier"} <Icone nom="fleche" taille={18} />
            </Link>
          )}
        </>}
      </Feuille>

      {/* « Recommencer mon choix » : retire d'un coup les idées pas encore commencées */}
      <Feuille ouverte={aConfirmer} onFermer={() => setAConfirmer(false)} titre="Recommencer mon choix ?">
        <p className="m-0 text-[15px]">
          {libres.length
            ? `On retire ${libres.length} idée${libres.length > 1 ? "s" : ""} de ta semaine : tu pourras en choisir d'autres.`
            : "Toutes tes idées de la semaine sont déjà commencées : il n'y a rien à retirer d'ici."}
          {gardees.length > libres.length && ` ${gardees.length - libres.length} déjà commencée${gardees.length - libres.length > 1 ? "s restent" : " reste"} (change-les depuis Créer ou le calendrier).`}
        </p>
        <button type="button" className="btn" disabled={!libres.length} onClick={() => retirer(libres.map((x) => x.idee.id)).then(() => setAConfirmer(false))}>Oui, je recommence</button>
        <button type="button" className="btn btn-ghost" onClick={() => setAConfirmer(false)}>Annuler</button>
      </Feuille>

      {/* « Pourquoi on te la propose » : s'ouvre en touchant le titre */}
      <Feuille ouverte={pourquoi && !!carte} onFermer={() => setPourquoi(false)} titre="Pourquoi on te la propose">
        {carte && <>
          <p className="m-0 font-titre text-lg leading-tight">{titreIdee(carte)}</p>
          <p className="insight m-0">{enClair(carte)}</p>
          {ratio(carte) && <p className="m-0 text-sm text-muted">×{Math.round(ratio(carte)!)} sa moyenne chez {carte.compte_source}.</p>}
        </>}
      </Feuille>

      {/* Étape « Planifier » juste après ♥ (correction P0 du prototype V1) */}
      <Feuille ouverte={aPlanifier !== null} onFermer={() => planifier(null)} titre="Gardée ! Quel jour tu la postes ?">
        <p className="m-0 text-sm text-muted">Pendant que tu choisis, Program prépare ton plan de tournage. Si tu fermes, on la pose sur ton premier jour libre.</p>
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
      </Feuille>
    </Ecran>
  );
}
