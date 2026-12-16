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

// Vues moyennes de ses 7 derniers posts comparées aux 7 d'avant (les posts sans vues ne comptent pas).
// Ne dépend pas du calendrier : un compte qui n'a pas publié depuis 3 semaines a quand même ses 7 derniers posts.
// null si l'un des deux groupes n'a aucun post avec des vues.
export function evolutionDerniersPosts(posts: PostInsta[], n = 7): number | null {
  const r = recents(posts);
  const a = vuesMoyennes(r.slice(0, n)), b = vuesMoyennes(r.slice(n, 2 * n));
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

// « Tes Reels font 2,1× plus de vues que tes photos » : seulement si les deux existent et que l'écart est net
export function reelsContrePhotos(posts: PostInsta[]): { phrase: string; fois: number; gagnant: "reel" | "photo" } | null {
  const v = avecVues(posts);
  const r = moyenne(v.filter((p) => p.format === "reel").map((p) => p.vues));
  const ph = moyenne(v.filter((p) => p.format !== "reel").map((p) => p.vues));
  if (!r || !ph) return null;
  const fois = r >= ph ? r / ph : ph / r;
  if (fois < 1.3) return null;
  const f = fois.toFixed(1).replace(".0", "").replace(".", ",");
  return r >= ph
    ? { phrase: `Tes Reels font ${f}× plus de vues que tes photos.`, fois, gagnant: "reel" }
    : { phrase: `Tes photos font ${f}× plus de vues que tes Reels.`, fois, gagnant: "photo" };
}

// Son meilleur jour de publication (moyenne des vues par jour de la semaine, au moins 2 jours différents)
export function meilleurJour(posts: PostInsta[]): { jour: string; fois: number } | null {
  const v = avecVues(posts).filter((p) => p.date);
  const parJour = new Map<number, number[]>();
  for (const p of v) { const j = new Date(p.date!).getDay(); parJour.set(j, [...(parJour.get(j) ?? []), p.vues]); }
  if (parJour.size < 2) return null;
  const base = moyenne(v.map((p) => p.vues))!;
  const [j, vues] = [...parJour.entries()].sort((a, b) => moyenne(b[1])! - moyenne(a[1])!)[0];
  const fois = moyenne(vues)! / base;
  if (fois < 1.3 || vues.length < 2) return null;
  const nom = new Date(2026, 0, 4 + j).toLocaleDateString("fr-FR", { weekday: "long" }); // 4 janvier 2026 = dimanche
  return { jour: nom, fois };
}

// Un titre court pour un post : la 1re phrase de sa légende
export function titreCourt(p: PostInsta): string {
  const t = p.legende.split(/[\n.!?]/)[0].replace(/#\S+/g, "").trim();
  if (!t) return p.format === "reel" ? "Reel" : p.format === "carrousel" ? "Carrousel" : "Photo";
  return t.length > 42 ? t.slice(0, 40).trimEnd() + "…" : t;
}

export const fois = (x: number) => `×${x >= 10 ? Math.round(x) : x.toFixed(1).replace(".0", "").replace(".", ",")}`;
export const pourcent = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0).replace(".", ",")} %`;
export const dateCourte = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "");
