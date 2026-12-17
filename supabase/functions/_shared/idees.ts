// Program : logique pure de la recherche d'idées (sans réseau, testable avec Node).
// Utilisée par la fonction « chercher-idees ».
//
// Principe : pour chaque compte de référence, on compare chaque post à la moyenne (médiane) du compte.
// Un Reel qui fait 3 fois plus de vues que d'habitude chez @gymshark, c'est un format qui accroche :
// c'est lui qu'on propose à Léa.

import { corrigerFrancais, REGLE_FRANCAIS } from "./francais.ts";

export interface MediaBD {
  id?: string;
  permalink?: string;
  caption?: string;
  media_type?: string;          // IMAGE, VIDEO, CAROUSEL_ALBUM
  media_product_type?: string;  // FEED, REELS
  media_url?: string;           // le fichier ; Meta ne le donne pas pour un Reel avec une musique sous licence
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
  maxParCompte?: number;    // pour ne pas avoir 8 idées du même compte (4 par défaut)
  maxAgeJours?: number;     // on ignore les posts trop vieux
  maintenant?: Date;
  photosSeulement?: boolean; // que des photos et carrousels (pour en garder quelques-uns chaque semaine)
  reelsSeulement?: boolean; // par défaut : que des Reels ; false en repli, pour ajouter photos et carrousels
  minRatio?: number;        // par défaut 1 : au moins aussi bien que la moyenne du compte
  exclure?: Set<string>;    // les posts (url_post) qu'elle a déjà gardés ou écartés : jamais reproposés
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

// Variété : 4 idées au plus par compte, à tous les passages et dans la liste finale (Reels + photos).
// Ex. : sans cette limite, 8 idées sur 15 venaient de @aurelie.canzoneri.
export const MAX_PAR_COMPTE = 4;

// Garde l'ordre, et pas plus de max idées d'un même compte
export function limiterParCompte<T extends { compte_source: string }>(idees: T[], max = MAX_PAR_COMPTE): T[] {
  const n = new Map<string, number>();
  return idees.filter((i) => { const k = (n.get(i.compte_source) ?? 0) + 1; n.set(i.compte_source, k); return k <= max; });
}

export function choisirIdees(comptes: CompteBD[], o: Options): IdeeCandidate[] {
  const maxParCompte = o.maxParCompte ?? MAX_PAR_COMPTE;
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
        // Déjà gardé ou écarté : on le retire AVANT de choisir, pour que les places aillent à des idées nouvelles
        if (o.exclure?.has(m.permalink!)) continue;
        if (m.timestamp && maintenant - Date.parse(m.timestamp) > maxAge) continue;
        if (o.photosSeulement ? formatDuMedia(m) === "reel" : (o.reelsSeulement ?? true) && formatDuMedia(m) !== "reel") continue;
        // Un Reel sans fichier vidéo ne se regarde pas dans le guide pour filmer : on ne le propose pas
        if (formatDuMedia(m) === "reel" && !m.media_url) continue;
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

// Combien d'idées proposer : au moins 15, trois fois son rythme de publication au-delà (21 au plus)
// Ex. Naali, 3 posts par semaine : 15 idées ; 7 posts par semaine : 21.
export function nbIdees(postsParSemaine: number | null | undefined): number {
  const p = Number(postsParSemaine) || 4;
  return Math.min(21, Math.max(15, p * 3)); // assez de choix pour en garder plusieurs par semaine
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
  pourquoi: string;   // d'abord la raison : ce qui accroche, ou pourquoi on l'écarte
  reproductible: boolean;
  titre: string;      // ce qu'on filme (Reel) ou ce qu'on photographie (photo, carrousel), 60 caractères max
}

// L'ordre des champs compte : Gemini écrit sa raison avant de trancher, il se contredit moins.
export const SCHEMA_TRI = {
  type: "object",
  properties: {
    idees: {
      type: "array",
      items: {
        type: "object",
        properties: {
          url_post: { type: "string" },
          pourquoi: { type: "string" },
          reproductible: { type: "boolean" },
          titre: { type: "string" },
        },
        required: ["url_post", "pourquoi", "reproductible", "titre"],
      },
    },
  },
  required: ["idees"],
};

const vide = (x: unknown) => (x === null || x === undefined || x === "" ? "non renseigné" : String(x));

export function construirePromptTri(candidats: CandidatTri[], m: Marque): string {
  const lignes = [
    "Tu es stratège de contenu Instagram pour des petites marques.",
    "Voici des posts qui ont marché mieux que d'habitude chez des comptes de la niche. Pour CHAQUE post, dis si la créatrice ci-dessous peut le refaire, seule, avec son téléphone et ses produits, et transforme-le en idée concrète pour elle.",
    "",
    "## La créatrice",
    `- Marque : ${vide(m.nom_marque)} · Activité : ${vide(m.activite)}`,
    `- Cible : ${vide(m.cible)} · Ton : ${vide(m.ton)} · Niche : ${vide(m.niche)}`,
    "",
    "## Les posts",
    ...candidats.map((c, i) => `${i + 1}. ${c.url_post} · ${c.format} de ${c.compte_source} · ${c.pourquoi_proposee}\n   Légende : ${(c.legende ?? c.titre).replace(/\s+/g, " ").slice(0, 300)}`),
    "",
    "## Règles",
    "- L'objectif de la créatrice : la VISIBILITÉ (toucher des gens qui ne la suivent pas encore). Les Reels sont les plus nombreux, mais elle veut aussi quelques photos : garde une photo ou un carrousel dès qu'il est facile à refaire avec un téléphone et ses produits.",
    "- Remplis les champs dans l'ordre : d'abord « pourquoi », puis « reproductible », puis « titre ».",
    "- « pourquoi » : une phrase simple. Si tu gardes le post : ce qui accroche (humour, avant/après, curiosité, identification...). Si tu l'écartes : la raison.",
    "- « reproductible » : false si le post est une annonce (nouveau produit, nouveauté, lancement, date, collaboration), un concours ou un jeu, une promo, des soldes ou un code de réduction, s'il repose sur une célébrité, un gros budget, un lieu ou un événement impossible à refaire, ou s'il ne marche que grâce à la notoriété du compte source. Sinon true. Si ta raison décrit un défaut, « reproductible » est false.",
    "- Préfère les formats qui font venir de nouvelles personnes : tendance ou son repris, humour, POV, avant/après, tuto rapide, coulisses, « 3 erreurs », réaction, défi.",
    "- « titre » : en français, 60 caractères maximum. Pour un Reel, il dit CE QU'ON FILME (ce qu'on voit à l'écran). Pour une photo ou un carrousel, il dit CE QU'ON PHOTOGRAPHIE. Il est adapté aux produits de la créatrice. Interdit : reprendre le titre ou la légende du compte source, son nom, un hashtag, « Présentation de », « notre », « nouveau ». Exemples : « Mes mains enfilent une bague, en gros plan, en 3 gestes » (Reel), « Ma bague portée au soleil, sur une main bronzée » (photo).",
    "- Langue : écris « pourquoi » et « titre » dans un français correct, AVEC tous les accents (é, è, ê, à, â, ù, û, î, ï, ô), les cédilles (ç) et les apostrophes. Jamais de texte sans accents : écris « Compilation de ratés drôles », pas « Compilation de ratees droles ».",
    "- Renvoie une entrée par post, avec la même « url_post ».",
    REGLE_FRANCAIS,
  ];
  return lignes.join("\n");
}

// Filet de sécurité : si Gemini dit lui-même que c'est une annonce ou une promo, on n'en veut pas,
// même s'il a répondu « reproductible ». Exemple : « C'est une simple annonce de nouveauté ».
const REJET_DANS_LE_TEXTE = /(annonce|nouveauté|nouveaux? produits?|nouvelles? collections?|\bnotre nouv|\bnos nouv|lancement|présentation de (notre|nos|la nouvelle|le nouveau)|\bpromos?\b|réduction|soldes|concours|giveaway|à gagner|collab)/i;

// Gemini répond parfois « true » ou « false » en texte (quand il répond sans le format imposé)
function estOui(x: unknown): boolean {
  return x === true || (typeof x === "string" && /^(true|oui|vrai)$/i.test(x.trim()));
}

// Applique les verdicts. Règle : on ne propose QUE ce que Gemini a clairement validé.
// Rejet, réponse floue, pas de verdict, pas de titre : l'idée part. Mieux vaut moins d'idées que des mauvaises.
// Surtout des Reels, et quelques photos ou carrousels (PART_PHOTOS au plus), dans l'ordre du score.
// Exemple avec Léa : 12 idées = 9 Reels et 3 photos. S'il manque de Reels, les photos complètent.
export const PART_PHOTOS = 0.25;
export function appliquerTri(candidats: CandidatTri[], brut: unknown, nb: number): IdeeCandidate[] {
  const liste = Array.isArray((brut as { idees?: unknown })?.idees) ? (brut as { idees: unknown[] }).idees : [];
  const verdicts = new Map<string, Partial<Verdict>>();
  for (const x of liste) {
    const v = x as Partial<Verdict>;
    if (typeof v?.url_post === "string") verdicts.set(v.url_post.trim(), v);
  }
  const garde: IdeeCandidate[] = [];
  for (const c of candidats) {
    const v = verdicts.get(c.url_post);
    if (!v || !estOui(v.reproductible)) continue;
    const titre = typeof v.titre === "string" ? corrigerFrancais(v.titre.trim()) : "";
    const raison = typeof v.pourquoi === "string" ? corrigerFrancais(v.pourquoi.trim()).replace(/\.$/, "") : "";
    if (!titre || REJET_DANS_LE_TEXTE.test(titre) || REJET_DANS_LE_TEXTE.test(raison) || estNonReproductible(titre)) continue;
    const { legende: _l, ...idee } = c as CandidatTri;
    garde.push({ ...idee, titre: titre.slice(0, 80), pourquoi_proposee: raison ? `${raison}. ${c.pourquoi_proposee}` : c.pourquoi_proposee });
  }
  const varie = limiterParCompte(garde);
  const reels = varie.filter((i) => i.format === "reel");
  const autres = varie.filter((i) => i.format !== "reel");
  const nbPhotos = Math.min(autres.length, Math.max(Math.round(nb * PART_PHOTOS), nb - reels.length));
  return melanger(reels.slice(0, nb - nbPhotos), autres.slice(0, nbPhotos));
}

// Répartit les photos au milieu des Reels, pour qu'elles ne soient pas toutes à la fin
function melanger<T>(reels: T[], photos: T[]): T[] {
  const pas = photos.length ? Math.max(1, Math.floor(reels.length / photos.length)) : 0;
  const reste = [...photos], sortie: T[] = [];
  reels.forEach((r, i) => { sortie.push(r); if (pas && (i + 1) % pas === 0 && reste.length) sortie.push(reste.shift()!); });
  return [...sortie, ...reste];
}

// Combien de verdicts Gemini a rendus : zéro veut dire que le tri n'a pas vraiment eu lieu
export function nbVerdicts(brut: unknown): number {
  const liste = (brut as { idees?: unknown })?.idees;
  return Array.isArray(liste) ? liste.length : 0;
}
