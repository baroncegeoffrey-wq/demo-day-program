// Les chiffres de la créatrice : lus sur Instagram par analyser-compte-dev (etape « stats »), puis calculés ici.
// Servent à « Ta niche, décryptée » et à l'accueil. On n'affiche que des chiffres réels ou calculés à partir
// de données réelles : quand une donnée manque, le calcul renvoie null et le bloc n'apparaît pas.
//
// Exemple : Léa (@atelierlea) a 2 400 abonnés et 24 posts lus. Ses Reels font 3 100 vues en moyenne,
// son engagement est de 4,2 %, et son record est le Reel du 3 décembre (18 k vues, ×5,8 sa moyenne).

import type { SupabaseClient } from "@supabase/supabase-js";

const FONCTION = "analyser-compte-dev"; // la version en ligne ne connaît pas « stats »

export interface PostInsta {
  id: string;
  format: "reel" | "photo" | "carrousel";
  jaime: number | null;
  commentaires: number | null;
  vues: number | null;
  date: string | null;       // ISO
  image: string | null;      // miniature (Reel) ou photo
  lien: string | null;
  legende: string;
}
export interface StatsInsta { username: string; abonnes: number | null; posts: PostInsta[]; gagnes_7j: number | null }

// Gardé pour la session : Meta limite à environ 200 appels par heure
const memoire = new Map<string, StatsInsta>();
const cle = (nom: string) => `program:stats:${nom}`;

export async function lireStats(sb: SupabaseClient, compte: string): Promise<StatsInsta | null> {
  const nom = compte.replace(/^@/, "").trim().toLowerCase();
  if (!nom) return null;
  const deja = memoire.get(nom);
  if (deja) return deja;
  try {
    const s = sessionStorage.getItem(cle(nom));
    if (s) { const v = JSON.parse(s) as StatsInsta; memoire.set(nom, v); return v; }
  } catch { /* pas de sessionStorage : on relit */ }
  const { data, error } = await sb.functions.invoke(FONCTION, { body: { etape: "stats", instagram: nom } });
  if (error || !data?.posts) return null;
  const v = data as StatsInsta;
  memoire.set(nom, v);
  try { sessionStorage.setItem(cle(nom), JSON.stringify(v)); } catch { /* plein : tant pis */ }
  return v;
}

// ---------- Les calculs ----------

const moyenne = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
// La médiane : un seul Reel viral (789 k) ne fausse plus tout. Ex. [800, 900, 1 000, 1 200, 789 000] → 1 000
const mediane = (xs: number[]) => {
  if (!xs.length) return null;
  const t = [...xs].sort((a, b) => a - b), m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
};
const avecVues = (posts: PostInsta[]) => posts.filter((p): p is PostInsta & { vues: number } => typeof p.vues === "number");
const ilYa = (jours: number) => Date.now() - jours * 86_400_000;
const temps = (p: PostInsta) => (p.date ? new Date(p.date).getTime() : 0);

// Vues moyennes de ses Reels (null si aucun Reel avec des vues)
export function vuesMoyennesReels(s: StatsInsta): number | null {
  return moyenne(avecVues(s.posts).filter((p) => p.format === "reel").map((p) => p.vues));
}

// Vues moyennes de tous ses posts qui ont des vues (la base du « ×3 ta moyenne »)
export function vuesMoyennes(posts: PostInsta[]): number | null {
  return moyenne(avecVues(posts).map((p) => p.vues));
}

// Engagement : (j'aime + commentaires) / abonnés, en moyenne par post. 0,042 = 4,2 %
export function engagement(s: StatsInsta, posts = s.posts): number | null {
  if (!s.abonnes) return null;
  const parPost = posts.filter((p) => p.jaime !== null || p.commentaires !== null).map((p) => ((p.jaime ?? 0) + (p.commentaires ?? 0)) / s.abonnes!);
  return moyenne(parPost);
}

// Les plus vus, avec « ×N ta moyenne »
export function meilleurs(posts: PostInsta[], n: number, base = vuesMoyennes(posts)): (PostInsta & { vues: number; fois: number | null })[] {
  return avecVues(posts).sort((a, b) => b.vues - a.vues).slice(0, n)
    .map((p) => ({ ...p, fois: base ? p.vues / base : null }));
}

export const derniersJours = (posts: PostInsta[], jours: number, decalage = 0) =>
  posts.filter((p) => temps(p) >= ilYa(jours + decalage) && temps(p) < ilYa(decalage));

// Ses posts du plus récent au plus ancien
const recents = (posts: PostInsta[]) => [...posts].sort((a, b) => temps(b) - temps(a));

// Vues MÉDIANES de ses 7 derniers posts comparées à celles des 7 d'avant (les posts sans vues ne comptent pas).
// La médiane, et pas la moyenne : un seul Reel viral à 789 k dans les 7 d'avant donnait « −91 % » pour rien.
// Ne dépend pas du calendrier : un compte qui n'a pas publié depuis 3 semaines a quand même ses 7 derniers posts.
// null si l'un des deux groupes n'a aucun post avec des vues.
export function evolutionDerniersPosts(posts: PostInsta[], n = 7): number | null {
  const r = recents(posts);
  const med = (xs: PostInsta[]) => mediane(avecVues(xs).map((p) => p.vues));
  const a = med(r.slice(0, n)), b = med(r.slice(n, 2 * n));
  return a !== null && b ? (a - b) / b : null;
}

// Ses 7 derniers posts, le plus ancien à gauche, pour le graphique. vues = null pour un post sans vues (une photo).
export function derniersPosts(posts: PostInsta[], n = 7): { id: string; date: string; vues: number | null; format: PostInsta["format"] }[] {
  return recents(posts).slice(0, n).reverse().map((p) => ({
    id: p.id, format: p.format, vues: p.vues,
    date: p.date ? new Date(p.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) : "",
  }));
}

// Le nombre de posts des 30 derniers jours (même 0)
export const postsCeMois = (posts: PostInsta[]) => derniersJours(posts, 30).length;

// « Tes Reels font 2,1× plus de vues que tes photos » : médianes des vues, au moins 2 posts de chaque format,
// et un écart net (×1,3). Sinon rien : un seul Reel viral ne suffit pas à conclure.
export function reelsContrePhotos(posts: PostInsta[]): { phrase: string; fois: number; gagnant: "reel" | "photo" } | null {
  const v = avecVues(posts);
  const med = (xs: number[]) => (xs.length >= 2 ? mediane(xs) : null);
  const r = med(v.filter((p) => p.format === "reel").map((p) => p.vues));
  const ph = med(v.filter((p) => p.format !== "reel").map((p) => p.vues));
  if (!r || !ph) return null;
  const fois = r >= ph ? r / ph : ph / r;
  if (fois < 1.3) return null;
  const f = fois.toFixed(1).replace(".0", "").replace(".", ",");
  return r >= ph
    ? { phrase: `Tes Reels font ${f}× plus de vues que tes photos.`, fois, gagnant: "reel" }
    : { phrase: `Tes photos font ${f}× plus de vues que tes Reels.`, fois, gagnant: "photo" };
}

// Son meilleur jour de publication : la médiane des vues de ce jour-là contre sa médiane habituelle.
// Seulement les jours qui ont au moins 2 posts avec des vues, et un écart net (×1,3). Sinon null.
// Ex. : mardi = 1 seul Reel viral → ce jour ne compte pas ; mardi = [3 000, 4 200] contre 1 000 d'habitude → « ×3,6 ».
export function meilleurJour(posts: PostInsta[]): { jour: string; fois: number } | null {
  const v = avecVues(posts).filter((p) => p.date);
  const base = mediane(v.map((p) => p.vues));
  if (!base) return null;
  const parJour = new Map<number, number[]>();
  for (const p of v) { const j = new Date(p.date!).getDay(); parJour.set(j, [...(parJour.get(j) ?? []), p.vues]); }
  const jours = [...parJour.entries()].filter(([, vues]) => vues.length >= 2).map(([j, vues]) => ({ j, fois: mediane(vues)! / base }));
  if (jours.length < 2) return null;
  const meilleur = jours.sort((a, b) => b.fois - a.fois)[0];
  if (meilleur.fois < 1.3) return null;
  const nom = new Date(2026, 0, 4 + meilleur.j).toLocaleDateString("fr-FR", { weekday: "long" }); // 4 janvier 2026 = dimanche
  return { jour: nom, fois: meilleur.fois };
}

// Un titre court pour un post : la 1re phrase de sa légende. Si elle fait moins de 3 mots
// ou n'a que des emojis (« Désolé », « 🫢⚠️ »), on écrit plutôt « Reel du 8 déc. » (ou « Photo du… »).
export function titreCourt(p: PostInsta): string {
  const t = p.legende.split(/[\n.!?]/)[0].replace(/[#@]\S+/g, "").trim();
  const mots = t.split(/\s+/).filter((m) => /\p{L}/u.test(m)).length;
  if (mots < 3) {
    const type = p.format === "reel" ? "Reel" : p.format === "carrousel" ? "Carrousel" : "Photo";
    return p.date ? `${type} du ${dateCourte(p.date)}` : type;
  }
  return t.length > 42 ? t.slice(0, 40).trimEnd() + "…" : t;
}

export const fois = (x: number) => `×${x >= 10 ? Math.round(x) : x.toFixed(1).replace(".0", "").replace(".", ",")}`;
export const pourcent = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0).replace(".", ",")} %`;
export const dateCourte = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "");

// ---------- La page Stats : une période (Jour, Semaine, Mois) ----------
// Exemple : Léa, onglet Semaine. Ses posts des 7 derniers jours font 5 200 vues, contre 3 900 les 7 jours d'avant (+33 %).

export type Periode = "jour" | "semaine" | "mois";
// Mois = 4 semaines pleines (28 jours) : le graphique a une barre par semaine, 4 ou 5 selon le jour de la semaine
export const JOURS_PERIODE: Record<Periode, number> = { jour: 1, semaine: 7, mois: 28 };

const somme = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) : null);
const interactions = (p: PostInsta) => (p.jaime === null && p.commentaires === null ? null : (p.jaime ?? 0) + (p.commentaires ?? 0));

export interface Chiffre { valeur: number; evolution: number | null }
// posts : le nombre de posts de la période affichée. coupee : la période a été raccourcie parce que nos 24 posts
// ne remontent pas jusqu'à son début (cases = le nombre de jours ou de semaines gardés, depuis = son premier jour).
export interface Bilan {
  posts: number; vues: Chiffre | null; interactions: Chiffre | null; engagement: Chiffre | null;
  coupee: boolean; cases: number; depuis: Date;
}

// Les chiffres d'une liste de posts. null quand la donnée n'existe pas (aucun Reel avec des vues, abonnés inconnus ou à 0)
function chiffres(s: StatsInsta, posts: PostInsta[]) {
  const vues = somme(avecVues(posts).map((p) => p.vues));
  const inter = somme(posts.map(interactions).filter((x): x is number => x !== null));
  const eng = s.abonnes ? engagement(s, posts) : null;
  return { vues, inter, eng };
}

// Pas d'évolution quand la période est à 0 : « −100 % » ferait peur pour rien
const evol = (a: number | null, b: number | null | undefined) => (a && b ? (a - b) / b : null);

// Jusqu'où remontent les posts lus : la fonction en lit 24 au plus. Avec 24 posts, ceux d'avant le plus ancien
// n'ont pas été lus ; avec moins de 24, on a tout le compte (null = aucune limite).
function luDepuis(s: StatsInsta): number | null {
  if (s.posts.length < 24) return null;
  const t = s.posts.filter((p) => p.date).map(temps);
  return t.length ? Math.min(...t) : null;
}

// Les cases de la période : Jour = les 24 dernières heures, Semaine = les 7 derniers jours (un par jour),
// Mois = les semaines du lundi au dimanche qui touchent les 28 derniers jours (4 ou 5).
// On ne garde que les cases couvertes en entier par les posts lus : jamais une semaine vide qui n'a pas été lue.
// Ex. : 24 posts depuis le 20/11, onglet Mois le 17/12 → semaines du 23/11, 30/11, 07/12, 14/12 ; pas celle du 16/11.
interface Case { cle: string; libelle: string; de: Date; a: Date }
function cases(s: StatsInsta, periode: Periode): { liste: Case[]; coupee: boolean } {
  const auJour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const aujourdHui = auJour(new Date());
  const toutes: Case[] = [];
  if (periode === "jour") {
    toutes.push({ cle: "jour", libelle: "", de: new Date(ilYa(1)), a: new Date(Date.now() + 1) });
  } else {
    const debut = new Date(aujourdHui); debut.setDate(debut.getDate() - (JOURS_PERIODE[periode] - 1));
    if (periode === "semaine") {
      for (let i = 0; i < 7; i++) {
        const de = new Date(debut); de.setDate(de.getDate() + i);
        const a = new Date(de); a.setDate(a.getDate() + 1);
        const libelle = `${de.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")} ${de.getDate()}`;
        toutes.push({ cle: de.toISOString(), libelle, de, a });
      }
    } else {
      const lundi = new Date(debut); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
      for (let de = lundi; de <= aujourdHui; ) {
        const a = new Date(de); a.setDate(a.getDate() + 7);
        toutes.push({ cle: de.toISOString(), libelle: `sem. ${de.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`, de: de < debut ? debut : de, a });
        de = a;
      }
    }
  }
  const lu = luDepuis(s);
  if (lu === null || periode === "jour") return { liste: toutes, coupee: false };
  const gardees = toutes.filter((c) => c.de.getTime() >= lu);
  // Les posts lus ne couvrent même pas une case entière : on garde la plus récente
  return { liste: gardees.length ? gardees : toutes.slice(-1), coupee: gardees.length < toutes.length };
}

const dans = (posts: PostInsta[], de: number, a: number) => posts.filter((p) => p.date && temps(p) >= de && temps(p) < a);

// Le bilan de la période, comparé à la période d'avant (même durée, juste avant) seulement si on a tous ses posts
// et au moins 3 posts de chaque côté. Avec 1 ou 2 posts, « −100 % » ou « +400 % » ne veut rien dire.
export function bilan(s: StatsInsta, periode: Periode): Bilan {
  const { liste, coupee } = cases(s, periode);
  const de = liste[0].de.getTime(), a = liste[liste.length - 1].a.getTime();
  const maintenant = dans(s.posts, de, a);
  const avant = dans(s.posts, de - (a - de), de);
  const lu = luDepuis(s);
  const couvre = !coupee && (lu === null || lu <= de - (a - de));
  const x = chiffres(s, maintenant);
  const y = couvre && maintenant.length >= 3 && avant.length >= 3 ? chiffres(s, avant) : null;
  const c = (v: number | null, w: number | null | undefined): Chiffre | null => (v === null ? null : { valeur: v, evolution: evol(v, w) });
  return {
    posts: maintenant.length, vues: c(x.vues, y?.vues), interactions: c(x.inter, y?.inter), engagement: c(x.eng, y?.eng),
    coupee, cases: liste.length, depuis: liste[0].de,
  };
}

// Les barres du graphique : les vues des posts publiés ce jour-là (Semaine) ou cette semaine-là (Mois),
// seulement sur les cases couvertes par les posts lus. vues = null quand aucun post de la case n'a de vues.
export interface Barre { cle: string; libelle: string; vues: number | null; posts: number }
export function barres(s: StatsInsta, periode: Periode): Barre[] {
  if (periode === "jour") return [];
  return cases(s, periode).liste.map(({ cle, libelle, de, a }) => {
    const d = dans(s.posts, de.getTime(), a.getTime());
    return { cle, libelle, posts: d.length, vues: somme(avecVues(d).map((p) => p.vues)) };
  });
}

// « Tes Reels font 2× plus d'engagement que tes photos » : j'aime + commentaires moyens par post,
// au moins 2 posts de chaque côté et un écart net (×1,3). Le nombre d'abonnés s'annule dans le rapport.
export function meilleurFormat(posts: PostInsta[]): { phrase: string; fois: number } | null {
  const moy = (xs: PostInsta[]) => {
    const v = xs.map(interactions).filter((x): x is number => x !== null);
    return v.length >= 2 ? moyenne(v) : null;
  };
  const r = moy(posts.filter((p) => p.format === "reel"));
  const ph = moy(posts.filter((p) => p.format !== "reel"));
  if (!r || !ph) return null;
  const f = r >= ph ? r / ph : ph / r;
  if (f < 1.3) return null;
  const x = f.toFixed(1).replace(".0", "").replace(".", ",");
  return r >= ph
    ? { phrase: `Tes Reels font ${x}× plus d'engagement que tes photos et carrousels.`, fois: f }
    : { phrase: `Tes photos et carrousels font ${x}× plus d'engagement que tes Reels.`, fois: f };
}

// Ses 3 meilleurs posts : classés par j'aime + commentaires (le seul chiffre commun aux Reels et aux photos)
export function top3(posts: PostInsta[]): (PostInsta & { inter: number })[] {
  return posts.map((p) => ({ ...p, inter: interactions(p) })).filter((p): p is PostInsta & { inter: number } => p.inter !== null)
    .sort((a, b) => b.inter - a.inter).slice(0, 3);
}
