"use client";
// E9-E10 Stats. En haut : ses vrais chiffres Instagram (lus par analyser-compte-dev, action « stats », via lireStats),
// par période (Jour, Semaine, Mois). En dessous : les posts publiés avec Program, leurs vues, j'aime et commentaires
// (table statistique, relevée chaque jour par Make via relever-stats, ou tout de suite avec « Mettre à jour »).
// On n'affiche que des chiffres réels : quand une donnée manque, le bloc n'apparaît pas.
// Exemple : Léa, onglet Semaine : 5 200 vues (+33 %), 410 j'aime + commentaires, 4,2 % d'engagement.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { nombre } from "@/lib/format";
import { titreIdee } from "@/lib/aides";
import { barres, bilan, dateCourte, lireStats, meilleurFormat, top3, type Chiffre, type Periode, type StatsInsta } from "@/lib/stats";

export default function PageStats() {
  return <Protege>{() => <Ecran><StatsInstagram /><PubliesProgram /></Ecran>}</Protege>;
}

// ---------- Ses chiffres Instagram ----------

const PERIODES: { id: Periode; nom: string; texte: string }[] = [
  { id: "jour", nom: "Jour", texte: "ces dernières 24 h" },
  { id: "semaine", nom: "Semaine", texte: "ces 7 derniers jours" },
  { id: "mois", nom: "Mois", texte: "ces 4 dernières semaines" },
];

function StatsInstagram() {
  const [compte, setCompte] = useState<string | null | undefined>(undefined); // undefined : on lit encore
  const [stats, setStats] = useState<StatsInsta | null>(null);
  const [erreur, setErreur] = useState(false);
  const [periode, setPeriode] = useState<Periode>("semaine");

  const charger = useCallback(async () => {
    setErreur(false);
    const sb = supabase();
    const { data } = await sb.from("creatrice").select("compte_instagram").maybeSingle();
    const c = (data?.compte_instagram as string | null) ?? null;
    setCompte(c);
    if (!c) return;
    const s = await lireStats(sb, c); // gardé pour la session : Meta limite le nombre d'appels
    if (s) setStats(s); else setErreur(true);
  }, []);
  useEffect(() => { const t = setTimeout(charger, 0); return () => clearTimeout(t); }, [charger]);

  const titre = <h1 className="m-0 text-[28px] leading-tight">Tes <em>stats</em></h1>;

  if (compte === undefined || (compte && !stats && !erreur)) {
    return <>{titre}<p className="m-0 animate-pulse text-sm font-bold text-muted">On lit ton compte Instagram…</p></>;
  }
  if (!compte) {
    return (
      <>{titre}
        <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-paper p-5">
          <b className="font-titre text-lg leading-tight">Connecte ton compte Instagram pour voir tes vrais chiffres.</b>
          <p className="m-0 text-sm text-muted">On lit seulement tes publications publiques.</p>
          <Link href="/niche" className="btn">Connecter mon Instagram <Icone nom="fleche" taille={18} /></Link>
        </section>
      </>
    );
  }
  if (erreur || !stats) {
    return (
      <>{titre}
        <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-paper p-5" role="alert">
          <b className="font-titre text-lg leading-tight">Instagram n&apos;a pas répondu.</b>
          <p className="m-0 text-sm text-muted">Ça arrive quand Meta est saturé. Réessaie dans un instant.</p>
          <button onClick={() => { setStats(null); setErreur(false); charger(); }} className="btn">Réessayer</button>
        </section>
      </>
    );
  }

  const p = PERIODES.find((x) => x.id === periode)!;
  const b = bilan(stats, periode);
  // Nos 24 posts ne remontent pas jusqu'au début de la période : la phrase dit ce qu'on a vraiment lu
  const texte = !b.coupee ? p.texte
    : periode === "mois" ? (b.cases > 1 ? `ces ${b.cases} dernières semaines` : "cette semaine")
    : `depuis le ${b.depuis.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
  const cartes: { t: string; c: Chiffre; v: string }[] = [
    b.vues ? { t: "Vues", c: b.vues, v: nombre(b.vues.valeur) } : null,
    b.interactions ? { t: "J'aime + commentaires", c: b.interactions, v: nombre(b.interactions.valeur) } : null,
    b.engagement ? { t: "Engagement", c: b.engagement, v: pourcentFin(b.engagement.valeur) } : null,
  ].filter((x): x is { t: string; c: Chiffre; v: string } => !!x);
  const graph = barres(stats, periode);
  const aDesVues = graph.some((x) => x.vues !== null);
  const max = Math.max(0, ...graph.map((x) => x.vues ?? 0));
  const format = meilleurFormat(stats.posts);
  const top = top3(stats.posts);

  return (
    <>
      <div className="flex flex-col gap-1">
        {titre}
        <p className="m-0 text-sm font-bold text-muted">
          @{stats.username}{stats.abonnes !== null && <> · {nombre(stats.abonnes)} abonné{stats.abonnes > 1 ? "s" : ""}</>}
        </p>
      </div>

      <div role="tablist" aria-label="Période" className="grid grid-cols-3 gap-1 rounded-full bg-paper p-1 border border-line">
        {PERIODES.map((x) => (
          <button key={x.id} role="tab" aria-selected={periode === x.id} onClick={() => setPeriode(x.id)}
            className={`min-h-11 rounded-full text-sm font-extrabold transition ${periode === x.id ? "bg-plum text-cream" : "text-plum/70"}`}>
            {x.nom}
          </button>
        ))}
      </div>

      {b.posts === 0 ? (
        <p className="insight m-0">Aucun post publié {texte}. Les chiffres apparaissent dès ton prochain post.</p>
      ) : cartes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className={`grid gap-2 ${cartes.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {cartes.map((x) => (
              <div key={x.t} className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-paper p-3 border border-line">
                <span className="text-[11px] font-extrabold leading-tight text-muted">{x.t}</span>
                <b className="font-titre text-[22px] leading-tight">{x.v}</b>
                <Evolution e={x.c.evolution} />
              </div>
            ))}
          </div>
          <p className="m-0 text-[12px] text-muted">
            {b.posts > 1 ? `Tes ${b.posts} posts publiés ${texte}, comparés` : `Ton post publié ${texte}, comparé`} à la période d&apos;avant quand on l&apos;a.
          </p>
        </div>
      )}

      {aDesVues && (
        <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-paper p-4">
          <div className="flex h-32 items-end gap-1.5" role="img" aria-label={periode === "semaine" ? "Vues des posts publiés chaque jour" : "Vues des posts publiés chaque semaine"}>
            {graph.map((x) => (
              <div key={x.cle} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                {x.vues !== null ? (
                  <>
                    <span className="text-[10px] font-bold text-muted">{nombre(x.vues)}</span>
                    <span className={`w-full rounded-md ${x.vues === max ? "bg-lagoon" : "bg-soft"}`} style={{ height: `${max ? Math.max(4, (x.vues / max) * 70) : 4}%` }} />
                  </>
                ) : (
                  <span className="h-[4%] w-full rounded-md bg-[#eeeaf0]" title={x.posts ? "Pas de vues pour ces posts (photos)" : "Pas de post"} />
                )}
                <span className="truncate text-[10px] font-extrabold text-muted">{x.libelle}</span>
              </div>
            ))}
          </div>
          <p className="m-0 text-[12px] text-muted">
            {periode === "semaine" ? "Vues des posts publiés ce jour-là." : "Vues des posts publiés cette semaine-là."} Les photos n&apos;ont pas de vues.
          </p>
        </section>
      )}

      {format && (
        <section className="rounded-[24px] bg-plum p-5 text-cream">
          <p className="eyebrow !text-cream/70">Ton meilleur format</p>
          <p className="m-0 mt-1 font-titre text-xl leading-snug">{format.phrase}</p>
          <p className="m-0 mt-2 text-[12px] text-cream/70">J&apos;aime + commentaires moyens par post, sur tes {stats.posts.length} derniers posts.</p>
        </section>
      )}

      {top.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="eyebrow">Ton top {top.length}</p>
          <div className="grid grid-cols-2 gap-2">
            {top.map((x, i) => (
              <a key={x.id} href={x.lien ?? undefined} target="_blank" rel="noreferrer"
                className={`relative block overflow-hidden rounded-2xl bg-plum ${i === 0 ? "col-span-2 aspect-[4/3]" : "aspect-[4/5]"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {x.image && <img src={x.image} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_30%]" />}
                <span className="absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-cream font-serif text-lg italic text-plum">{i + 1}</span>
                <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-plum/90 to-transparent px-3 pb-3 pt-10 text-cream">
                  <b className={`font-titre leading-tight ${i === 0 ? "text-2xl" : "text-base"}`}>
                    {x.format === "reel" && x.vues !== null ? `${nombre(x.vues)} vues` : x.jaime !== null ? `${nombre(x.jaime)} j'aime` : `${nombre(x.inter)} commentaires`}
                  </b>
                  <span className="text-[12px] font-bold text-cream/80">
                    {[x.format === "reel" ? "Reel" : x.format === "carrousel" ? "Carrousel" : "Photo", dateCourte(x.date)].filter(Boolean).join(" · ")}
                  </span>
                  {x.lien && <span className="mt-1 text-[12px] font-extrabold underline">Voir sur Instagram ↗</span>}
                </span>
              </a>
            ))}
          </div>
          <p className="m-0 text-[12px] text-muted">Classés par j&apos;aime + commentaires, sur tes {stats.posts.length} derniers posts.</p>
        </section>
      )}
    </>
  );
}

// L'engagement en % : 2 décimales sous 0,1 % (0,04 %), jamais « 0,0 % » quand il y a des j'aime ou des commentaires
function pourcentFin(x: number): string {
  const p = x * 100;
  if (p === 0) return "0 %";
  const t = p < 0.1 ? p.toFixed(2) : p < 10 ? p.toFixed(1) : p.toFixed(0);
  if (Number(t) === 0) return "< 0,01 %";
  return `${t.replace(".", ",")} %`;
}

// « +12 % », « −8 % » ou « Stable », seulement quand on a la période d'avant
function Evolution({ e }: { e: number | null }) {
  if (e === null || !Number.isFinite(e)) return null;
  const r = Math.round(e * 100);
  if (r === 0) return <span className="text-[11px] font-bold text-muted">Stable</span>;
  return <span className={`text-[11px] font-extrabold ${r > 0 ? "text-lagoon" : "text-[#B3261E]"}`}>{r > 0 ? "+" : "−"}{Math.abs(r)} % vs avant</span>;
}

// ---------- Publiés avec Program ----------

interface Releve { date_releve: string; vues: number; jaime: number; commentaires: number }
interface PostPublie {
  id: string; date_publication: string; instagram_url: string | null;
  idee: { titre: string; format: string; storyboard: string | null; composition_image: string | null } | null;
  statistique: Releve[];
}

function PubliesProgram() {
  const [posts, setPosts] = useState<PostPublie[] | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [maj, setMaj] = useState<"" | "en_cours" | "ok" | string>("");

  const charger = useCallback(async () => {
    const { data } = await supabase().from("post")
      .select("id, date_publication, instagram_url, idee(titre, format, storyboard, composition_image), statistique(date_releve, vues, jaime, commentaires)")
      .eq("statut", "publie").order("date_publication", { ascending: false });
    const p = ((data ?? []) as unknown as PostPublie[]).map((x) => ({
      ...x, statistique: [...(x.statistique ?? [])].sort((a, b) => a.date_releve.localeCompare(b.date_releve)),
    }));
    // Le meilleur post (le plus de vues au dernier relevé) en premier
    p.sort((a, b) => (dernier(b)?.vues ?? 0) - (dernier(a)?.vues ?? 0));
    setPosts(p);
    setOuvert((o) => o ?? p[0]?.id ?? null);
  }, []);

  useEffect(() => { const t = setTimeout(charger, 0); return () => clearTimeout(t); }, [charger]);

  // Demande à Instagram les chiffres du jour, puis relit la table
  async function mettreAJour() {
    setMaj("en_cours");
    const { data, error } = await supabase().functions.invoke("relever-stats", { body: {} });
    if (error) { setMaj("Instagram n'a pas répondu, réessaie dans un instant."); return; }
    const releves = (data?.releves ?? []) as { ok: boolean }[];
    const perdus = releves.filter((r) => !r.ok).length;
    if (releves.length && perdus === releves.length) setMaj("Instagram ne retrouve pas ces posts : vérifie qu'ils sont bien en ligne.");
    else if (data?.attention) setMaj("J'aime et commentaires à jour. Les vues ne sont pas encore lisibles.");
    else setMaj(perdus ? `Chiffres à jour, sauf ${perdus} post${perdus > 1 ? "s" : ""} introuvable${perdus > 1 ? "s" : ""} sur Instagram.` : "ok");
    await charger();
  }

  if (posts === null) return <Chargement texte="On charge tes posts publiés…" />;

  const total = posts.reduce((s, p) => ({
    vues: s.vues + (dernier(p)?.vues ?? 0), jaime: s.jaime + (dernier(p)?.jaime ?? 0), commentaires: s.commentaires + (dernier(p)?.commentaires ?? 0),
  }), { vues: 0, jaime: 0, commentaires: 0 });

  return (
    <>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-5">
        <div>
          <p className="eyebrow">Publiés avec Program</p>
          <h2 className="mt-1 text-[24px] leading-tight">Ce qui <em>a marché</em></h2>
        </div>
        {posts.length > 0 && (
          <button onClick={mettreAJour} disabled={maj === "en_cours"} className="btn btn-ghost !min-h-11 !w-auto flex-none !text-sm">
            {maj === "en_cours" ? "Lecture…" : "Mettre à jour"}
          </button>
        )}
      </div>
      {maj && maj !== "en_cours" && (
        <p className="m-0 text-sm font-bold text-muted" role="status">{maj === "ok" ? "Chiffres à jour." : maj}</p>
      )}

      {posts.length === 0 ? (
        <Vide titre={<>Ton premier <em>bilan</em></>} texte="Ton premier bilan arrive après ton premier post."
          action={<Link href="/idees" className="btn mt-2 max-w-64">Voir mes idées <Icone nom="fleche" taille={18} /></Link>} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Vues", total.vues], ["J'aime", total.jaime], ["Commentaires", total.commentaires]].map(([l, v]) => (
              <div key={l} className="card !px-1.5 !py-3">
                <b className="block font-titre text-2xl">{nombre(v as number)}</b>
                <small className="text-xs font-bold text-muted">{l}</small>
              </div>
            ))}
          </div>

          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {posts.map((p, rang) => {
              const d = dernier(p);
              const ouvre = ouvert === p.id;
              return (
                <li key={p.id} className="card flex flex-col gap-3">
                  <button onClick={() => setOuvert(ouvre ? null : p.id)} className="flex items-center gap-3 text-left" aria-expanded={ouvre}>
                    <span className={`grid h-12 w-12 flex-none place-items-center rounded-xl font-serif text-2xl italic ${rang === 0 ? "bg-lagoon text-white" : "bg-soft text-lagoon"}`}>{rang + 1}</span>
                    <span className="flex-1">
                      <b className="block font-titre leading-tight">{p.idee ? titreIdee(p.idee) : "Post"}</b>
                      <span className="text-sm text-muted">Publié le {new Date(p.date_publication).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>
                    </span>
                    <span className="text-right">
                      {d ? (
                        <><b className="block font-titre text-lg">{nombre(d.vues)}</b><small className="text-xs text-muted">vues</small></>
                      ) : <small className="text-xs font-bold text-muted">à venir</small>}
                    </span>
                  </button>
                  {ouvre && <Detail releves={p.statistique} />}
                  {ouvre && p.instagram_url && (
                    <a href={p.instagram_url} target="_blank" rel="noreferrer" className="text-sm font-extrabold text-lagoon underline">Voir sur Instagram</a>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="insight m-0">Ce qui marche nourrit tes prochaines idées : on cherche des formats proches de ton meilleur post.</p>
        </>
      )}
    </>
  );
}

function dernier(p: PostPublie): Releve | undefined {
  return p.statistique[p.statistique.length - 1];
}

// L'évolution des vues, jour après jour, en barres simples
function Detail({ releves }: { releves: Releve[] }) {
  if (!releves.length) return <p className="m-0 text-sm text-muted">Pas encore de chiffres : touche « Mettre à jour » pour les lire sur Instagram.</p>;
  const max = Math.max(...releves.map((r) => r.vues), 1);
  const d = releves[releves.length - 1];
  return (
    <div className="apparait flex flex-col gap-3 border-t border-line pt-3">
      <div className="flex h-28 items-end gap-2" role="img" aria-label="Vues par jour">
        {releves.map((r) => (
          <div key={r.date_releve} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[11px] font-extrabold text-lagoon">{nombre(r.vues)}</span>
            <i className="block w-full rounded-t-lg bg-lagoon" style={{ height: `${Math.max(6, (r.vues / max) * 80)}px` }} />
            <small className="text-[10px] font-bold text-muted">{new Date(`${r.date_releve}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <span className="chip">{nombre(d.vues)} vues</span>
        <span className="chip">{nombre(d.jaime)} j&apos;aime</span>
        <span className="chip">{nombre(d.commentaires)} commentaires</span>
      </div>
    </div>
  );
}
