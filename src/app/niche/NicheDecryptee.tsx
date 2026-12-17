"use client";
// « Ta niche, décryptée » : juste après l'analyse, ce qu'on a compris de son compte et de sa niche.
// Que des chiffres réels (lus sur Instagram) ou calculés à partir d'eux : si une donnée manque, le bloc n'apparaît pas.
//
//   Analyse terminée · Ta niche, décryptée.        une phrase avec ses vrais chiffres
//   [abonnés][vues moy. Reels][engagement][record]
//   Ta niche (prune) : la niche, comptes suivis · posts étudiés · abonnés
//   Tes posts qui marchent le mieux                 4 cartes 9:16, « ×3 ta moyenne »
//   Ce qui cartonne chez les autres                 les idées déjà trouvées, « ×6 sa normale », Détails
//   Ton prochain test (prune)                       une phrase tirée de ses chiffres
//   Les comptes qu'on suit pour toi                 avec « retirer »
//   [ Voir mes idées de la semaine → ]
//
// Deux usages : juste après l'analyse (page /niche, on peut retirer des comptes), et en consultation
// sur la page « Ma niche » (/ma-niche) : même écran, sans « retirer », avec la date de l'analyse en surtitre.
//
// Exemple : Léa, 2,4 k abonnés, ses Reels font 3,1 k vues en moyenne, record le 3 déc. (18 k vues).

import { useState } from "react";
import { Icone } from "@/components/ui/Icone";
import { Miniature } from "@/app/idees/ApercuIdee";
import { nombre } from "@/lib/format";
import type { Idee } from "@/lib/supabase";
import {
  dateCourte, engagement, fois, meilleurJour, meilleurs, pourcent, reelsContrePhotos, titreCourt, vuesMoyennes, vuesMoyennesReels,
  type StatsInsta,
} from "@/lib/stats";

export interface ResultatNiche {
  compte_lu: boolean;
  profil: { username: string; abonnes: number | null; bio: string | null } | null;
  analyse: { nom_marque: string; activite: string; cible: string; ton: string; niche: string; territoire_marque: string };
  comptes: { compte: string; abonnes: number | null; nb_posts: number | null; raison: string }[];
  proposes: number;
}

// « 6,8 fois sa moyenne » dans pourquoi_proposee → 6.8
export function ratioIdee(i: Idee): number | null {
  const m = i.pourquoi_proposee.match(/(\d+(?:,\d+)?) fois sa moyenne/);
  return m ? Number(m[1].replace(",", ".")) : null;
}
// La raison sans les chiffres de fin : « Le vote fait commenter. 4 M vues chez @x, 6,8 fois sa moyenne » → « Le vote fait commenter. »
const raisonIdee = (i: Idee) => i.pourquoi_proposee.replace(/\s*[\d,]+\s*(?:k|M)?\s*\S+ chez @[\w.]+, [\d,]+ fois sa moyenne\.?$/, "").trim();

function IconeReel() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Reel">
      <rect x="3" y="3" width="18" height="18" rx="5" /><path d="M3 8.5h18M8 3l3 5.5M14 3l3 5.5" /><path d="m10 12 4.5 2.5L10 17z" fill="currentColor" />
    </svg>
  );
}

function Tuile({ fond, titre, valeur, detail, sombre = false }: { fond: string; titre: string; valeur: string; detail?: string; sombre?: boolean }) {
  return (
    <div className={`flex flex-col gap-0.5 rounded-[20px] p-3.5 ${sombre ? "text-cream" : "text-plum"}`} style={{ background: fond }}>
      <span className={`text-[11px] font-extrabold uppercase tracking-wider ${sombre ? "text-cream/70" : "text-plum/60"}`}>{titre}</span>
      <b className="font-titre text-[26px] leading-tight">{valeur}</b>
      {detail && <span className={`text-[12px] ${sombre ? "text-cream/75" : "text-plum/70"}`}>{detail}</span>}
    </div>
  );
}

export function NicheDecryptee({ res, stats, idees, erreur, onRetirer, onIdees, onRefaire, surtitre = "Analyse terminée", avertissement, libelleRefaire = "Refaire l'analyse" }: {
  res: ResultatNiche;
  stats: StatsInsta | null;
  idees: Idee[];
  erreur: string | null;
  onRetirer?: (compte: string) => void; // absent en consultation : pas de bouton « retirer »
  surtitre?: string;
  libelleRefaire?: string;
  avertissement?: string; // ex. après une rectification : pourquoi la niche a changé
  onIdees: () => void;
  onRefaire?: () => void; // absent juste après l'analyse : on ne la refait que pour modifier sa niche (depuis « Ma niche »)
}) {
  const [detail, setDetail] = useState<string | null>(null);
  const a = res.analyse;
  const abonnes = stats?.abonnes ?? res.profil?.abonnes ?? null;
  const moyReels = stats ? vuesMoyennesReels(stats) : null;
  const eng = stats ? engagement(stats) : null;
  const base = stats ? vuesMoyennes(stats.posts) : null;
  const top = stats ? meilleurs(stats.posts, 4, base) : [];
  const record = top[0];
  const nbPosts = stats?.posts.length ?? 0;
  const autres = idees.filter((i) => (ratioIdee(i) ?? 0) >= 2).sort((x, y) => (ratioIdee(y) ?? 0) - (ratioIdee(x) ?? 0)).slice(0, 4);
  const format = stats ? reelsContrePhotos(stats.posts) : null;
  const jour = !format && stats ? meilleurJour(stats.posts) : null;

  // La phrase de résumé : seulement avec les chiffres qu'on a
  const morceaux = [
    abonnes !== null ? `${nombre(abonnes)} abonnés` : null,
    moyReels !== null ? `${nombre(Math.round(moyReels))} vues en moyenne sur tes Reels` : null,
    eng !== null ? `${pourcent(eng)} d'engagement` : null,
  ].filter(Boolean) as string[];
  const resume = morceaux.length
    ? `${morceaux.length > 1 ? morceaux.slice(0, -1).join(", ") + " et " + morceaux.at(-1) : morceaux[0]} : voilà ton point de départ dans ${a.niche}.`
    : `Ta niche : ${a.niche}.`;

  return (
    <>
      <div>
        <p className="eyebrow !text-lagoon">✦ {surtitre}</p>
        <h1 className="mt-1 text-[32px] leading-[1.05]">Ta niche, <em className="text-lagoon">décryptée.</em></h1>
        <p className="mt-2 text-[15px] text-plum/80">{resume}</p>
      </div>
      {avertissement && <p className="insight m-0">{avertissement}</p>}

      {/* 4 tuiles */}
      {(abonnes !== null || moyReels !== null || eng !== null || record) && (
        <div className="grid grid-cols-2 gap-2.5">
          {abonnes !== null && <Tuile fond="#E6F2EF" titre="Abonnés" valeur={nombre(abonnes)} />}
          {moyReels !== null && <Tuile fond="#F6EBCF" titre="Vues moyennes" valeur={nombre(Math.round(moyReels))} detail="sur tes Reels" />}
          {eng !== null && <Tuile fond="#E9E1F2" titre="Engagement" valeur={pourcent(eng)} detail="j'aime + commentaires / abonnés" />}
          {record && <Tuile fond="#2B1B3D" sombre titre="Ton record" valeur={`${nombre(record.vues)} vues`} detail={`${record.format === "reel" ? "Reel" : "Photo"} du ${dateCourte(record.date)}`} />}
        </div>
      )}

      {/* Ta niche */}
      <section className="rounded-[24px] bg-plum p-5 text-cream">
        <p className="eyebrow !text-cream/65">Ta niche</p>
        <p className="mt-1 font-serif text-[28px] italic leading-tight">{a.niche}</p>
        {a.territoire_marque && <p className="mt-1 text-[13px] text-cream/75">{a.territoire_marque}</p>}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            [String(res.comptes.length), "comptes suivis"],
            nbPosts ? [String(nbPosts), "posts étudiés"] : null,
            abonnes !== null ? [nombre(abonnes), "abonnés"] : null,
          ].filter((x): x is string[] => !!x).map(([v, l]) => (
            <span key={l} className="flex flex-col rounded-2xl bg-cream/10 py-2">
              <b className="font-titre text-[22px] leading-tight">{v}</b>
              <span className="text-[11px] text-cream/70">{l}</span>
            </span>
          ))}
        </div>
      </section>

      {/* Ses posts qui marchent le mieux */}
      {top.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[20px]">Tes posts qui <em>marchent le mieux</em></h2>
          <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {top.map((p) => (
              <a key={p.id} href={p.lien ?? undefined} target="_blank" rel="noreferrer" className="flex w-[138px] flex-none flex-col gap-1">
                <span className="relative block aspect-[9/16] overflow-hidden rounded-2xl bg-plum">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.image && <img src={p.image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  {p.fois !== null && p.fois >= 1 && (
                    <span className="absolute left-2 top-2 rounded-full bg-cream/95 px-2 py-0.5 text-[11px] font-extrabold text-plum">{fois(p.fois)} ta moyenne</span>
                  )}
                  <span className="absolute right-2 top-2 text-white drop-shadow">{p.format === "reel" ? <IconeReel /> : <span className="rounded-full bg-plum/70 px-1.5 text-[10px] font-extrabold">Photo</span>}</span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-plum/85 to-transparent px-2 pb-2 pt-6 font-titre text-[20px] font-semibold text-white">{nombre(p.vues)} <span className="text-[11px] font-bold">vues</span></span>
                </span>
                <span className="line-clamp-2 text-[13px] font-bold leading-snug">{titreCourt(p)}</span>
                <span className="text-[11px] text-muted">{dateCourte(p.date)}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Ce qui cartonne chez les autres */}
      {autres.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[20px]">Ce qui cartonne <em>chez les autres</em></h2>
          <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {autres.map((i) => (
              <div key={i.id} className="flex w-[138px] flex-none flex-col gap-1">
                <span className="relative block">
                  <Miniature idee={i} className="aspect-[9/16] w-full !rounded-2xl" />
                  <span className="absolute left-2 top-2 rounded-full bg-cream/95 px-2 py-0.5 text-[11px] font-extrabold text-plum">{fois(ratioIdee(i)!)} sa normale</span>
                  {i.nb_vues ? <span className="absolute inset-x-0 bottom-0 rounded-b-2xl bg-gradient-to-t from-plum/85 to-transparent px-2 pb-2 pt-6 font-titre text-[20px] font-semibold text-white">{nombre(i.nb_vues)} <span className="text-[11px] font-bold">vues</span></span> : null}
                </span>
                <span className="text-[12px] font-extrabold text-lagoon">{i.compte_source.startsWith("@") ? i.compte_source : "@" + i.compte_source}</span>
                <span className="line-clamp-2 text-[13px] font-bold leading-snug">{i.titre}</span>
                {raisonIdee(i) && (
                  <>
                    <button type="button" onClick={() => setDetail(detail === i.id ? null : i.id)} aria-expanded={detail === i.id}
                      className="lien self-start text-[12px]">Détails {detail === i.id ? "▴" : "▾"}</button>
                    {detail === i.id && <span className="text-[12px] leading-snug text-muted">{raisonIdee(i)}</span>}
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ton prochain test */}
      {(format || jour) && (
        <section className="rounded-[24px] bg-plum p-5 text-cream">
          <p className="eyebrow !text-cream/65">Ton prochain test</p>
          {format ? (
            <p className="mt-1 font-serif text-[24px] italic leading-tight">
              {format.phrase} Cette semaine, mise sur {format.gagnant === "reel" ? "les Reels" : "les photos"}.
            </p>
          ) : jour && (
            <p className="mt-1 font-serif text-[24px] italic leading-tight">
              Tes posts du {jour.jour} font {fois(jour.fois)} tes vues habituelles. Cette semaine, publie un {jour.jour}.
            </p>
          )}
        </section>
      )}

      {/* Les comptes qu'on suit pour toi */}
      <section className="flex flex-col gap-2">
        <div>
          <h2 className="text-[20px]">Les comptes qu&apos;on <em>suit pour toi</em></h2>
          <p className="m-0 text-[13px] text-muted">{res.proposes ? `${res.comptes.length} vérifiés sur ${res.proposes} proposés. ` : ""}Chaque lundi, on regarde ce qui marche chez eux.</p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {res.comptes.map((c) => (
            <li key={c.compte} className="card flex items-center gap-3 !p-3">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-plum font-titre text-cream">{c.compte[0]?.toUpperCase()}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <a href={`https://www.instagram.com/${c.compte}/`} target="_blank" rel="noreferrer" className="truncate font-extrabold">@{c.compte}</a>
                <span className="truncate text-[12px] text-muted">{[c.abonnes !== null ? `${nombre(c.abonnes)} abonnés` : "Compte de ta niche", c.raison].filter(Boolean).join(" · ")}</span>
              </span>
              {onRetirer && <button onClick={() => onRetirer(c.compte)} aria-label={`Retirer @${c.compte}`} className="grid h-11 w-11 place-items-center rounded-full text-muted">×</button>}
            </li>
          ))}
        </ul>
        {!res.comptes.length && <p className="insight m-0">Aucun compte vérifié. Refais l&apos;analyse dans un instant.</p>}
      </section>

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

      <div className="sticky bottom-0 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-4 pt-5">
        <button className="btn" disabled={!res.comptes.length} onClick={onIdees}>Voir mes idées de la semaine <Icone nom="fleche" taille={18} /></button>
        {onRefaire && <button className="lien self-center py-2 text-sm" onClick={onRefaire}>{libelleRefaire}</button>}
      </div>
    </>
  );
}
