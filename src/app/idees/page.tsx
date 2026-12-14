"use client";
// E2 Idées : les idées de la semaine, une carte à la fois (design du prototype V1).
//
//   Ta semaine se remplit : 1 / 3 jours           ← le rythme de Léa
//   [ le vrai post, lecteur Instagram ]
//   ×9  « This or I don't want it »                ← le titre, et combien de fois mieux que d'habitude
//   Pourquoi on te la propose, en clair
//   ✕  Garde ce qui te ressemble  ♥                ← sous le pouce
//
// ♥ garde l'idée, lance Gemini en arrière-plan (storyboard), puis demande « Quel jour ? » (étape Planifier).

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import { ReelSource } from "@/components/aides/ReelSource";
import { supabase, type Idee } from "@/lib/supabase";
import { chercherIdees, genererAide } from "@/lib/aides";
import { lundiCourt, nombre } from "@/lib/format";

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

function Idees() {
  const [idees, setIdees] = useState<Idee[] | null>(null);
  const [total, setTotal] = useState(0);
  const [joursPris, setJoursPris] = useState<string[]>([]);
  const [rythme, setRythme] = useState(3);
  const [aPlanifier, setAPlanifier] = useState<Idee | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState(false);
  const jours = useMemo(() => semaine(), []);

  useEffect(() => {
    const sb = supabase();
    sb.from("idee").select("*").eq("statut", "proposee").order("nb_vues", { ascending: false, nullsFirst: false })
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return; }
        // Les meilleurs d'abord : le plus grand « fois sa moyenne »
        const l = (data as Idee[]).sort((a, b) => (ratio(b) ?? 0) - (ratio(a) ?? 0));
        setIdees(l); setTotal(l.length);
      });
    sb.from("idee").select("jour_prevu").eq("statut", "gardee").not("jour_prevu", "is", null)
      .then(({ data }) => setJoursPris((data ?? []).map((x) => x.jour_prevu as string)));
    sb.from("creatrice").select("posts_par_semaine").maybeSingle().then(({ data }) => setRythme(data?.posts_par_semaine ?? 3));
  }, []);

  async function swiper(idee: Idee, statut: "gardee" | "ecartee") {
    setIdees((l) => l?.filter((x) => x.id !== idee.id) ?? null);
    const { error } = await supabase().from("idee").update({ statut }).eq("id", idee.id);
    if (error) { setErreur(error.message); return; }
    if (statut === "gardee") {
      setAPlanifier(idee); // étape « Planifier »
      genererAide(supabase(), idee.id).catch((e) => console.warn("Aide non générée :", e.message));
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
    setJoursPris((j) => [...j, jour]);
  }

  const carte = idees?.[0];
  const rang = total - (idees?.length ?? 0) + 1;
  const semaineDuJour = new Set(joursPris.filter((j) => jours.some((x) => x.cle === j)));
  const aujourdhui = jours.find((x) => x.date.toDateString() === new Date().toDateString())?.cle ?? jours[0].cle;

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Semaine du {lundiCourt()} · {semaineDuJour.size} sur {rythme} posts prévus</p>
        <h1 className="mt-1 text-[28px] leading-tight">Tes idées <em>de la semaine</em></h1>
      </div>

      {/* Ta semaine se remplit (prototype V1) */}
      <Link href="/calendrier" className="card flex flex-col gap-2 !p-3">
        <span className="flex justify-between text-[13px] font-extrabold">
          <span>Ta semaine se remplit</span><span className="text-lagoon">{semaineDuJour.size} / {rythme} jours</span>
        </span>
        <span className="grid grid-cols-7 gap-1">
          {jours.map((j) => (
            <span key={j.cle} className="flex flex-col items-center gap-0.5">
              <i className={`grid h-7 w-full place-items-center rounded-lg text-[11px] font-extrabold not-italic ${semaineDuJour.has(j.cle) ? "bg-lagoon text-white" : "border border-dashed border-line text-muted"}`}>
                {semaineDuJour.has(j.cle) ? "✓" : "+"}
              </i>
              <small className="text-[10px] font-bold capitalize text-muted">{j.date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</small>
            </span>
          ))}
        </span>
      </Link>

      {erreur && <p className="insight !border-plum">{erreur}</p>}
      {idees === null && !erreur && <Chargement texte="On cherche ce qui marche dans ta niche..." />}

      {idees && !carte && (
        <Vide titre={<>Tout est <em>swipé</em></>} texte="Tes nouvelles idées arrivent lundi. Tu peux aussi relancer la veille de ta niche maintenant."
          action={<div className="mt-2 flex w-full max-w-72 flex-col gap-2">
            <button className="btn" disabled={recherche} onClick={nouvellesIdees}>{recherche ? "On regarde ta niche…" : "✦ Chercher de nouvelles idées"}</button>
            <Link href="/creer" className="btn btn-ghost">Préparer mes posts</Link>
          </div>} />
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

          <div className="flex items-start gap-3">
            {ratio(carte) && (
              <span className="flex flex-none flex-col items-center rounded-2xl bg-plum px-3 py-2 text-cream" title="Fois mieux que d'habitude">
                <b className="font-serif text-[26px] italic leading-none">×{Math.round(ratio(carte)!)}</b>
                <small className="text-[9px] font-extrabold uppercase tracking-wider text-cream/70">sa moyenne</small>
              </span>
            )}
            <h2 className="text-[21px] leading-tight">{carte.titre}</h2>
          </div>
          <p className="insight m-0"><b>Pourquoi on te la propose :</b> {enClair(carte)}</p>

          {/* Les actions, sous le pouce, au-dessus de la barre du bas */}
          <div className="sticky bottom-24 z-20 -mx-5 flex items-center justify-center gap-5 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-4">
            <button className="rond" aria-label="Passer cette idée" onClick={() => swiper(carte, "ecartee")}><Icone nom="croix" /></button>
            <p className="m-0 max-w-32 text-center text-xs leading-tight text-muted">Garde ce qui te ressemble, passe le reste</p>
            <button className="rond rond-lagon" aria-label="Garder cette idée" onClick={() => swiper(carte, "gardee")}><Icone nom="coeur" plein /></button>
          </div>
        </article>
      )}

      {/* Étape « Planifier » juste après ♥ (correction P0 du prototype V1) */}
      <Feuille ouverte={aPlanifier !== null} onFermer={() => planifier(null)} titre="Gardée ! Quel jour tu la postes ?">
        <p className="m-0 text-sm text-muted">Pendant que tu choisis, Gemini prépare ton plan de tournage.</p>
        <div className="grid grid-cols-4 gap-2">
          {jours.map((j) => {
            const passe = j.cle < aujourdhui;
            const pris = semaineDuJour.has(j.cle);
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
