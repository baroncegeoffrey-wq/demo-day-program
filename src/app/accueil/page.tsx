"use client";
// E1 Accueil (design du prototype V1) : où en est Léa, et SA prochaine action.
//
//   Bonjour Léa, tes idées sont prêtes
//   [Ta prochaine action]  ← calculée : filmer le post de demain, finir un post, swiper, ou chercher des idées
//   Cette semaine : 6 idées tirées de ce qui marche dans ta niche  [Voir mes idées]
//   À préparer : 3   |   Prochain post : jeudi 18:00
//   TON COMPTE · TES 7 DERNIERS POSTS   @atelierlea, +12 % de vues (médianes : 7 derniers posts contre les 7 d'avant, seulement en hausse), 4 tuiles, une barre par post
//   CE QUI A LE MIEUX MARCHÉ            ses 4 posts les plus vus parmi les 24 derniers, et une phrase (Reels contre photos)
// Ces blocs ne dépendent pas du calendrier : un compte qui n'a pas publié depuis 3 semaines les voit en entier.
//   TA SEMAINE                     ses prochains posts (jour, heure, à filmer / programmé)
// Que des chiffres réels (lus sur Instagram, voir src/lib/stats.ts) : sans donnée, le bloc ou la tuile n'apparaît pas.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, usePrenom } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase, type Idee } from "@/lib/supabase";
import { chercherIdees, lireAide, titreIdee } from "@/lib/aides";
import { lundiCourt, nombre } from "@/lib/format";
import { Miniature } from "@/app/idees/ApercuIdee";
import {
  derniersPosts, engagement, evolutionDerniersPosts, lireStats, meilleurs, pourcent, reelsContrePhotos, vuesMoyennes,
  type StatsInsta,
} from "@/lib/stats";

export default function PageAccueil() {
  return <Protege>{() => <Accueil />}</Protege>;
}

interface PostCourt { id: string; idee_id: string; date_publication: string; statut: string; idee: { titre: string; storyboard: string | null; composition_image: string | null } | null }
interface Action { surtitre: string; titre: string; texte: string; bouton: string; lien: string }
interface PostSemaine { id: string; idee_id: string; date_publication: string; statut: string; idee: Idee | null }
interface Ligne { cle: string; quand: Date; heure: boolean; idee: Idee; statut: "publie" | "programme" | "a_filmer" | "a_photographier"; lien: string }

// Le lundi de cette semaine (00:00) et le lundi suivant
function bornesSemaine() {
  const l = new Date(); l.setHours(0, 0, 0, 0); l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  const f = new Date(l); f.setDate(l.getDate() + 7);
  return { lundi: l, lundiSuivant: f };
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function IconeReel() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Reel">
      <rect x="3" y="3" width="18" height="18" rx="5" /><path d="M3 8.5h18M8 3l3 5.5M14 3l3 5.5" /><path d="m10 12 4.5 2.5L10 17z" fill="currentColor" />
    </svg>
  );
}

// Une carte de bloc, façon maquette : crème bordée, surtitre, titre en italique, lien en bas
function Bloc({ surtitre, pastille, titre, lien, texteLien, children }: {
  surtitre: string; pastille?: ReactNode; titre: ReactNode; lien: string; texteLien: string; children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-paper p-4">
      {/* Le titre n'est jamais coupé : s'il n'y a pas la place, la pastille passe en dessous */}
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 max-w-full">
          <p className="eyebrow">{surtitre}</p>
          <p className="m-0 mt-0.5 break-words font-serif text-[26px] italic leading-tight text-plum">{titre}</p>
        </div>
        {pastille}
      </div>
      {children}
      <Link href={lien} className="self-start py-1 text-[14px] font-extrabold text-lagoon">{texteLien} →</Link>
    </section>
  );
}
// fonce : une hausse (lagon plein). Une baisse n'a pas de pastille.
const Pastille = ({ children, fonce = false }: { children: ReactNode; fonce?: boolean }) => (
  <span className={`flex-none rounded-full px-2.5 py-1 text-[12px] font-extrabold ${fonce ? "bg-lagoon text-white" : "bg-soft text-lagoon"}`}>{children}</span>
);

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
  const [compte, setCompte] = useState<string | null>(null);
  const [rythme, setRythme] = useState<number | null>(null);
  const [stats, setStats] = useState<StatsInsta | null>(null);
  const [semaine, setSemaine] = useState<PostSemaine[]>([]);

  const charger = useCallback(async () => {
    const sb = supabase();
    // Nouvelle créatrice sans niche : on commence par « Trouve ma niche »
    const { data: univers } = await sb.from("univers_marque").select("comptes_reference").maybeSingle();
    if (!univers || !(univers.comptes_reference ?? []).length) { router.replace("/niche"); return; }
    const { lundi, lundiSuivant } = bornesSemaine();
    const [{ count }, { data: g }, { data: p }, { data: tous }, { data: cr }, { data: ps }] = await Promise.all([
      sb.from("idee").select("id", { count: "exact", head: true }).eq("statut", "proposee"),
      sb.from("idee").select("*").eq("statut", "gardee"),
      sb.from("post").select("id, idee_id, date_publication, statut, idee(titre, storyboard, composition_image)").neq("statut", "publie")
        .gte("date_publication", new Date(Date.now() - 86_400_000).toISOString()).order("date_publication"),
      sb.from("post").select("idee_id"),
      sb.from("creatrice").select("compte_instagram, posts_par_semaine").maybeSingle(),
      sb.from("post").select("id, idee_id, date_publication, statut, idee(*)")
        .gte("date_publication", lundi.toISOString()).lt("date_publication", lundiSuivant.toISOString()).order("date_publication"),
    ]);
    setCompte(cr?.compte_instagram ?? null);
    setRythme(cr?.posts_par_semaine ?? null);
    setSemaine((ps ?? []) as unknown as PostSemaine[]);
    if (cr?.compte_instagram) lireStats(sb, cr.compte_instagram).then(setStats);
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
        texte: aFilmer.format === "reel"
          ? (lireAide(aFilmer) ? "Ton plan de tournage est prêt. Filme les plans un par un, c'est 10 minutes." : "Gemini prépare ton plan de tournage. Ouvre-le dans une minute.")
          : (lireAide(aFilmer) ? "Tes conseils photo sont prêts. Suis les 4 gestes et prends ta photo." : "Gemini prépare tes conseils photo. Ouvre-les dans une minute."),
        bouton: aFilmer.format === "reel"
          ? (lireAide(aFilmer) ? "Filmer maintenant" : "Voir mon plan de tournage")
          : (lireAide(aFilmer) ? "Photographier maintenant" : "Voir mes conseils photo"),
        lien: `/idees/${aFilmer.id}`,
      }
    : brouillon
      ? { surtitre: "Presque fini", titre: brouillon.idee ? titreIdee(brouillon.idee) : "Ton post", texte: "Tes clips sont là. Relis la légende et programme-le.", bouton: "Finir mon post", lien: `/posts/${brouillon.id}` }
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

      {/* 1. Ton compte : ses 7 derniers posts (pas les 7 derniers jours) */}
      {stats && compte && (() => {
        const evo = evolutionDerniersPosts(stats.posts);
        const eng = engagement(stats);
        const moy = vuesMoyennes(stats.posts);
        const barres = derniersPosts(stats.posts);
        const max = Math.max(0, ...barres.map((b) => b.vues ?? 0));
        // La 2e tuile (en haut à droite) est toujours la tuile prune : ses nouvelles abonnées si Meta les donne, sinon son record
        const record = meilleurs(stats.posts, 1)[0];
        type Tuile = { t: string; v: string; fonce: boolean; lien?: string | null };
        const tuiles = [
          stats.abonnes !== null ? { t: "Abonnées", v: nombre(stats.abonnes), fonce: false } : null,
          stats.gagnes_7j !== null
            ? { t: "Nouvelles cette semaine", v: `+${nombre(stats.gagnes_7j)}`, fonce: true }
            : record ? { t: "Ton record", v: `${nombre(record.vues)} vues`, fonce: true, lien: record.lien } : null,
          moy !== null ? { t: "Vues moyennes", v: nombre(Math.round(moy)), fonce: false } : null,
          eng !== null ? { t: "Engagement", v: pourcent(eng), fonce: false } : null,
        ].filter((x): x is Tuile => !!x);
        return (
          <Bloc surtitre="Ton compte · tes 7 derniers posts" titre={compte.startsWith("@") ? compte : "@" + compte} lien="/stats" texteLien="Voir toutes mes stats"
            pastille={evo !== null && Math.round(evo * 100) >= 1 ? <Pastille fonce>+{Math.round(evo * 100)} % de vues</Pastille> : undefined}>
            <div className="grid grid-cols-2 gap-2">
              {tuiles.map((x) => {
                const classe = `flex flex-col rounded-2xl p-3 ${x.fonce ? "bg-[#2B1B3D] text-cream" : "bg-cream"}`;
                const contenu = (
                  <>
                    <span className={`text-[11px] font-extrabold uppercase tracking-wider ${x.fonce ? "text-cream/70" : "text-muted"}`}>{x.t}</span>
                    <b className="font-titre text-[22px] leading-tight">{x.v}</b>
                    {x.lien && <span className="text-[11px] font-bold text-cream/75">Voir sur Instagram ↗</span>}
                  </>
                );
                return x.lien
                  ? <a key={x.t} href={x.lien} target="_blank" rel="noreferrer" className={classe}>{contenu}</a>
                  : <div key={x.t} className={classe}>{contenu}</div>;
              })}
            </div>
            {barres.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex h-28 items-end gap-1.5" role="img" aria-label="Vues de tes 7 derniers posts">
                  {barres.map((b) => (
                    <div key={b.id} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      {b.vues !== null ? (
                        <>
                          <span className="text-[10px] font-bold text-muted">{nombre(b.vues)}</span>
                          <span className={`w-full rounded-md ${b.vues === max ? "bg-lagoon" : "bg-soft"}`} style={{ height: `${max ? Math.max(4, (b.vues / max) * 70) : 4}%` }} />
                        </>
                      ) : (
                        <>
                          <span className="text-[10px] font-bold text-muted">photo</span>
                          <span className="h-[14%] w-full rounded-md border border-dashed border-[#c9c3cf] bg-[#eeeaf0]" title="Pas de vues pour ce post" />
                        </>
                      )}
                      <span className="text-[10px] font-extrabold text-muted">{b.date}</span>
                    </div>
                  ))}
                </div>
                <p className="m-0 text-[12px] text-muted">Vues de tes {barres.length} derniers posts</p>
              </div>
            )}
          </Bloc>
        );
      })()}

      {/* 2. Ce qui a le mieux marché : parmi ses derniers posts (24 au plus), pas seulement ce mois-ci */}
      {stats && (() => {
        const top = meilleurs(stats.posts, 4);
        if (!top.length) return null;
        const phrase = reelsContrePhotos(stats.posts)?.phrase;
        return (
          <Bloc surtitre="Ce qui a le mieux marché" pastille={<Pastille>Tes {stats.posts.length} derniers posts</Pastille>} titre="Tes meilleurs posts" lien="/stats" texteLien="Voir tous mes posts">
            <div className="grid grid-cols-4 gap-1.5">
              {top.map((p) => (
                <a key={p.id} href={p.lien ?? undefined} target="_blank" rel="noreferrer" className="relative block aspect-[3/4] overflow-hidden rounded-xl bg-plum">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.image && <img src={p.image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  {p.format === "reel" && <span className="absolute right-1 top-1 text-white drop-shadow"><IconeReel /></span>}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-plum/85 to-transparent px-1 pb-1 pt-4 text-center text-[10px] font-extrabold uppercase text-white">
                    {p.format === "reel" ? `${nombre(p.vues)} vues` : "Photo"}
                  </span>
                </a>
              ))}
            </div>
            {phrase && <p className="m-0 text-[14px] font-bold">{phrase}</p>}
          </Bloc>
        );
      })()}

      {/* 3. Ta semaine */}
      {(() => {
        const { lundi, lundiSuivant } = bornesSemaine();
        const dimanche = new Date(lundiSuivant.getTime() - 86_400_000);
        const dates = `${lundi.getDate()} au ${dimanche.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
        const avecPost = new Set(semaine.map((p) => p.idee_id));
        const lignes: Ligne[] = [
          ...semaine.filter((p) => p.idee).map((p) => ({
            cle: p.id, quand: new Date(p.date_publication), heure: true, idee: p.idee!, lien: `/posts/${p.id}`,
            statut: (p.statut === "programme" || p.statut === "publie" ? p.statut : p.idee!.format === "reel" ? "a_filmer" : "a_photographier") as Ligne["statut"],
          })),
          ...gardees.filter((i) => i.jour_prevu && i.jour_prevu >= iso(lundi) && i.jour_prevu < iso(lundiSuivant) && !avecPost.has(i.id)).map((i) => ({
            cle: i.id, quand: new Date(`${i.jour_prevu}T12:00:00`), heure: false, idee: i, lien: `/idees/${i.id}`,
            statut: (i.format === "reel" ? "a_filmer" : "a_photographier") as Ligne["statut"],
          })),
        ].sort((x, y) => x.quand.getTime() - y.quand.getTime());
        const programmes = lignes.filter((l) => l.statut === "programme" || l.statut === "publie").length;
        return (
          <Bloc surtitre={`Ta semaine · ${dates}`} titre="Tes prochains posts" lien="/calendrier" texteLien="Voir mon calendrier"
            pastille={lignes.length ? <Pastille>{programmes} sur {rythme ?? lignes.length} programmé{programmes > 1 ? "s" : ""}</Pastille> : <Pastille>Vide</Pastille>}>
            {lignes.length ? (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {lignes.map((l) => (
                  <li key={l.cle}>
                    <Link href={l.lien} className="flex items-center gap-3 rounded-2xl bg-cream p-2">
                      <span className="w-14 flex-none text-center">
                        <b className="block font-titre text-[14px] capitalize leading-tight">{l.quand.toLocaleDateString("fr-FR", { weekday: "short" })}</b>
                        <span className="text-[12px] text-muted">{l.heure ? l.quand.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : l.quand.getDate()}</span>
                      </span>
                      <Miniature idee={l.idee} className="h-14 w-10" />
                      <span className="line-clamp-2 min-w-0 flex-1 text-[14px] font-bold leading-snug">{titreIdee(l.idee)}</span>
                      <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-extrabold ${l.statut === "programme" || l.statut === "publie" ? "bg-lagoon text-white" : "bg-[#F6EBCF] text-plum"}`}>
                        {l.statut === "publie" ? "✓ Publié" : l.statut === "programme" ? "✓ Programmé" : l.statut === "a_filmer" ? "À filmer" : "À photographier"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[14px] text-muted">Rien de prévu pour l&apos;instant. Choisis tes idées : elles se rangent toutes seules dans ta semaine.</p>
            )}
          </Bloc>
        );
      })()}

      {/* Automatisation : d'habitude lancée chaque lundi par Make, ici à la demande */}
      <div className="flex flex-col items-center gap-1 pb-2">
        <button className="lien py-2 text-[13px]" disabled={recherche === "en_cours"} onClick={nouvellesIdees}>
          {recherche === "en_cours" ? "On regarde ta niche…" : "Chercher de nouvelles idées maintenant"}
        </button>
        {recherche !== "non" && recherche !== "en_cours" && <p className="m-0 text-center text-[13px] font-bold text-lagoon">{recherche}</p>}
      </div>
    </Ecran>
  );
}
