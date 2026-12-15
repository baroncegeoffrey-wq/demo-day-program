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
  reelsSeulement?: boolean; // par défaut : que des Reels (le format qui apporte de la visibilité)
  minRatio?: number;        // par défaut 1 : au moins aussi bien que la moyenne du compte
}

// Les posts qu'une petite marque ne peut pas refaire pour gagner en visibilité : concours, promos, annonces
const NON_REPRODUCTIBLE = /\b(concours|giveaway|jeu[- ]concours|tirage au sort|à gagner|a gagner|gagne[rz]? (un|une|des|ta|ton|tes)|win (a|an|the)|code promo|promo code|-\d{2} ?%|soldes|black friday|cyber monday|ventes? privées?|sale ends|discount|lien en bio pour gagner|identifie \d|tag \d|tag (a|your) friend|just dropped|new (collection|drop|arrivals?)|nouvelle collection|now available|disponible (maintenant|dès|des aujourd)|en vente|pre-?order|précommande|launch(es|ing)?|lancement|on peut enfin vous le dire|advent calendar|calendrier de l'avent|collab(oration)?)/i;

export function estNonReproductible(legende: string | undefined): boolean {
  return NON_REPRODUCTIBLE.test(legende ?? "");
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
  const maxParCompte = o.maxParCompte ?? 4;
  const minRatio = o.minRatio ?? 1;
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
        if ((o.reelsSeulement ?? true) && formatDuMedia(m) !== "reel") continue;
        if (estNonReproductible(m.caption)) continue;
        const ratio = x!.valeur / med;
        if (ratio < minRatio) continue; // moins bien que d'habitude : pas une bonne idée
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
  return Math.min(15, Math.max(12, p * 3)); // assez de choix pour en garder plusieurs par semaine
}

// ---------- Le tri par Gemini : reproductible par une petite marque ? quel concept ? ----------
//
// Les chiffres disent ce qui marche chez les autres. Gemini dit ce qui est REFAISABLE par Léa,
// seule avec son téléphone, et réécrit le titre en concept clair (au lieu de la 1re ligne de la légende).
// Exemple : « Hot or not with fabletics » devient « Hot or not : 2 tenues, ta communauté vote ».

export interface Marque {
  nom_marque: string | null;
  activite: string | null;
  cible: string | null;
  ton: string | null;
  niche: string | null;
}

export interface CandidatTri extends IdeeCandidate {
  legende?: string;
}

export interface Verdict {
  url_post: string;
  reproductible: boolean;
  titre: string;      // le concept, adapté à la marque, 60 caractères max
  pourquoi: string;   // pourquoi ça marche, en une phrase simple
}

export const SCHEMA_TRI = {
  type: "object",
  properties: {
    idees: {
      type: "array",
      items: {
        type: "object",
        properties: {
          url_post: { type: "string" },
          reproductible: { type: "boolean" },
          titre: { type: "string" },
          pourquoi: { type: "string" },
        },
        required: ["url_post", "reproductible", "titre", "pourquoi"],
      },
    },
  },
  required: ["idees"],
};

const vide = (x: unknown) => (x === null || x === undefined || x === "" ? "non renseigné" : String(x));

export function construirePromptTri(candidats: CandidatTri[], m: Marque): string {
  const lignes = [
    "Tu es stratège de contenu Instagram pour des petites marques.",
    "Voici des posts qui ont marché mieux que d'habitude chez des comptes de la niche. Pour CHAQUE post, dis si la créatrice ci-dessous peut le refaire, seule, avec son téléphone et ses produits, et reformule-le en idée claire pour elle.",
    "",
    "## La créatrice",
    `- Marque : ${vide(m.nom_marque)} · Activité : ${vide(m.activite)}`,
    `- Cible : ${vide(m.cible)} · Ton : ${vide(m.ton)} · Niche : ${vide(m.niche)}`,
    "",
    "## Les posts",
    ...candidats.map((c, i) => `${i + 1}. ${c.url_post} · ${c.format} de ${c.compte_source} · ${c.pourquoi_proposee}\n   Légende : ${(c.legende ?? c.titre).replace(/\s+/g, " ").slice(0, 300)}`),
    "",
    "## Règles",
    "- L'objectif de la créatrice : la VISIBILITÉ (toucher des gens qui ne la suivent pas encore), avec des Reels qu'elle peut tourner seule.",
    "- « reproductible » : false si le post est un concours ou un jeu, une promo, des soldes ou un code de réduction, une annonce (lancement, date, collaboration), s'il repose sur une célébrité, un gros budget, un lieu ou un événement impossible à refaire. false aussi s'il ne fonctionne que grâce à la notoriété du compte source. Sinon true.",
    "- Préfère les formats qui font venir de nouvelles personnes : tendance ou son repris, humour, POV, avant/après, tuto rapide, coulisses, « 3 erreurs », réaction, défi.",
    "- « titre » : le CONCEPT du post adapté à cette marque, en français, 60 caractères maximum, sans nom de marque source ni hashtag (ex. « Hot or not : 2 tenues, ta communauté vote »).",
    "- « pourquoi » : une phrase simple sur ce qui accroche (humour, avant/après, curiosité, identification...).",
    "- Renvoie une entrée par post, avec la même « url_post ».",
  ];
  return lignes.join("\n");
}

// Applique les verdicts : on garde les reproductibles (dans l'ordre du score), on réécrit titre et raison.
// Si Gemini n'a rien dit d'un post, on le garde tel quel : le tri ne doit jamais faire perdre des idées.
export function appliquerTri(candidats: CandidatTri[], brut: unknown, nb: number): IdeeCandidate[] {
  const liste = Array.isArray((brut as { idees?: unknown })?.idees) ? (brut as { idees: unknown[] }).idees : [];
  const verdicts = new Map<string, Verdict>();
  for (const x of liste) {
    const v = x as Partial<Verdict>;
    if (typeof v?.url_post === "string") verdicts.set(v.url_post, v as Verdict);
  }
  const garde: IdeeCandidate[] = [];
  for (const c of candidats) {
    const v = verdicts.get(c.url_post);
    if (v && v.reproductible === false) continue;
    const titre = typeof v?.titre === "string" && v.titre.trim() ? v.titre.trim().slice(0, 80) : c.titre;
    const pourquoi = typeof v?.pourquoi === "string" && v.pourquoi.trim()
      ? `${v.pourquoi.trim().replace(/\.$/, "")}. ${c.pourquoi_proposee}`
      : c.pourquoi_proposee;
    const { legende: _l, ...idee } = c as CandidatTri;
    garde.push({ ...idee, titre, pourquoi_proposee: pourquoi });
    if (garde.length >= nb) break;
  }
  return garde;
}
