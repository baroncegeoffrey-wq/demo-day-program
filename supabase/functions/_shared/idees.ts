// Program : logique pure de la recherche d'idées (sans réseau, testable avec Node).
// Utilisée par la fonction « chercher-idees ».
//
// Principe : pour chaque compte de référence, on compare chaque post à la moyenne (médiane) du compte.
// Un Reel qui fait 3 fois plus de vues que d'habitude chez @gymshark, c'est un format qui accroche :
// c'est lui qu'on propose à Léa.

export interface MediaBD {
  id?: string;
  permalink?: string;
  caption?: string;
  media_type?: string;          // IMAGE, VIDEO, CAROUSEL_ALBUM
  media_product_type?: string;  // FEED, REELS
  like_count?: number;
  comments_count?: number;
  view_count?: number;
  timestamp?: string;
}

export interface CompteBD {
  username: string;
  media: MediaBD[];
}

export type Format = "reel" | "carrousel" | "photo";

export interface IdeeCandidate {
  url_post: string;
  compte_source: string;
  format: Format;
  nb_jaime: number | null;
  nb_vues: number | null;
  titre: string;
  pourquoi_proposee: string;
  score: number;
}

export interface Options {
  nb: number;               // combien d'idées en tout
  maxParCompte?: number;    // pour ne pas avoir 8 idées du même compte
  maxAgeJours?: number;     // on ignore les posts trop vieux
  maintenant?: Date;
}

export function formatDuMedia(m: MediaBD): Format {
  if (m.media_product_type === "REELS" || m.media_type === "VIDEO") return "reel";
  if (m.media_type === "CAROUSEL_ALBUM") return "carrousel";
  return "photo";
}

// Le lundi de la semaine (format AAAA-MM-JJ), pour la colonne idee.semaine
export function lundiDe(d: Date): string {
  const j = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const decalage = (j.getUTCDay() + 6) % 7; // lundi = 0
  j.setUTCDate(j.getUTCDate() - decalage);
  return j.toISOString().slice(0, 10);
}

export function mediane(nombres: number[]): number {
  const t = nombres.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!t.length) return 0;
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}

// Un titre court à partir de la légende : première phrase, sans hashtags ni mentions
export function titreDepuisLegende(legende: string | undefined, format: Format, compte: string): string {
  const premiere = String(legende ?? "")
    .split(/\n/)[0]
    .replace(/#[\p{L}\p{N}_]+/gu, "")
    .replace(/@[\w.]+/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const nomFormat = format === "reel" ? "Reel" : format === "carrousel" ? "Carrousel" : "Photo";
  if (premiere.length < 4) return `${nomFormat} de @${compte}`;
  if (premiere.length <= 70) return premiere;
  const coupe = premiere.slice(0, 70);
  return coupe.slice(0, Math.max(coupe.lastIndexOf(" "), 40)).trim() + "…";
}

export function chiffre(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(".0", "").replace(".", ",") + " M";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(".0", "").replace(".", ",") + " k";
  return String(Math.round(n));
}

// La mesure qui compte : les vues pour un Reel (si Meta les donne), sinon j'aime + commentaires
function mesure(m: MediaBD): { valeur: number; unite: "vues" | "interactions" } | null {
  if (formatDuMedia(m) === "reel" && typeof m.view_count === "number") return { valeur: m.view_count, unite: "vues" };
  if (typeof m.like_count === "number" || typeof m.comments_count === "number") {
    return { valeur: (m.like_count ?? 0) + (m.comments_count ?? 0), unite: "interactions" };
  }
  return null;
}

export function choisirIdees(comptes: CompteBD[], o: Options): IdeeCandidate[] {
  const maxParCompte = o.maxParCompte ?? 3;
  const maxAge = (o.maxAgeJours ?? 120) * 86_400_000;
  const maintenant = (o.maintenant ?? new Date()).getTime();
  const candidats: IdeeCandidate[] = [];

  for (const c of comptes) {
    const nom = c.username.replace(/^@/, "");
    const mesures = c.media.map((m) => ({ m, x: mesure(m) })).filter((e) => e.x && e.m.permalink);
    for (const unite of ["vues", "interactions"] as const) {
      const groupe = mesures.filter((e) => e.x!.unite === unite);
      const med = mediane(groupe.map((e) => e.x!.valeur));
      if (med <= 0) continue;
      for (const { m, x } of groupe) {
        if (m.timestamp && maintenant - Date.parse(m.timestamp) > maxAge) continue;
        const ratio = x!.valeur / med;
        if (ratio < 1) continue; // moins bien que d'habitude : pas une bonne idée
        const format = formatDuMedia(m);
        candidats.push({
          url_post: m.permalink!,
          compte_source: "@" + nom,
          format,
          nb_jaime: m.like_count ?? null,
          nb_vues: format === "reel" ? (m.view_count ?? null) : null,
          titre: titreDepuisLegende(m.caption, format, nom),
          pourquoi_proposee: `${chiffre(x!.valeur)} ${unite} chez @${nom}, ${ratio.toFixed(1).replace(".", ",")} fois sa moyenne`,
          score: ratio,
        });
      }
    }
  }

  // Les meilleurs d'abord, sans dépasser maxParCompte, et sans doublon
  candidats.sort((a, b) => b.score - a.score);
  const choisis: IdeeCandidate[] = [];
  const parCompte = new Map<string, number>();
  const vus = new Set<string>();
  for (const c of candidats) {
    if (choisis.length >= o.nb) break;
    if (vus.has(c.url_post)) continue;
    const n = parCompte.get(c.compte_source) ?? 0;
    if (n >= maxParCompte) continue;
    choisis.push(c);
    vus.add(c.url_post);
    parCompte.set(c.compte_source, n + 1);
  }
  return choisis;
}

// Combien d'idées proposer : deux fois son rythme de publication, entre 6 et 10
export function nbIdees(postsParSemaine: number | null | undefined): number {
  const p = Number(postsParSemaine) || 4;
  return Math.min(10, Math.max(6, p * 2));
}
