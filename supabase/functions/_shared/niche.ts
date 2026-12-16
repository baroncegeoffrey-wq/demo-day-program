// « Trouve ma niche » : à partir du compte Instagram d'une créatrice (bio, derniers posts),
// Gemini déduit sa niche, sa cible, son ton, et propose des comptes pro à suivre pour la veille.
// On vérifie ensuite chaque compte proposé avec Business Discovery : on ne garde que ceux qui existent.
//
// Exemple avec Léa (@atelierlea, céramique faite main) : niche « céramique artisanale »,
// cible « femmes 25-40 ans qui aiment la déco slow », comptes : @…, @…, vérifiés un par un.

import { corrigerFrancais, REGLE_FRANCAIS } from "./francais.ts";

export interface ProfilInstagram {
  username: string;
  nom: string | null;
  bio: string | null;
  abonnes: number | null;
  nb_posts: number | null;
  legendes: string[];   // légendes des derniers posts
}

export interface AnalyseNiche {
  nom_marque: string;
  activite: string;
  cible: string;
  ton: string;
  niche: string;
  territoire_marque: string;
  candidats: { compte: string; raison: string }[];
}

export function construirePromptNiche(profil: ProfilInstagram | null, description: string | null): string {
  return [
    "Tu es stratège Instagram pour des petites marques et des solo-entrepreneuses en France.",
    "Analyse cette créatrice et trouve sa niche, puis propose des comptes Instagram à suivre pour s'inspirer.",
    "",
    "## Son compte",
    profil
      ? [
          `- @${profil.username}${profil.nom ? ` (${profil.nom})` : ""}, ${profil.abonnes ?? "?"} abonnés, ${profil.nb_posts ?? "?"} posts`,
          `- Bio : ${profil.bio || "vide"}`,
          "- Ses derniers posts :",
          ...profil.legendes.slice(0, 12).map((l) => `  - ${l.replace(/\s+/g, " ").slice(0, 220)}`),
        ].join("\n")
      : "- Compte non lisible (compte personnel ou introuvable).",
    description ? `- Ce qu'elle dit faire : ${description.slice(0, 400)}` : "",
    "",
    "## Ce que tu rends (JSON uniquement, en français)",
    "{",
    '  "nom_marque": "le nom de sa marque ou de son activité",',
    '  "activite": "ce qu\'elle vend ou fait, en une phrase",',
    '  "cible": "sa cliente type, en une phrase",',
    '  "ton": "son ton en 3 à 6 mots",',
    '  "niche": "sa niche en 2 à 5 mots",',
    '  "territoire_marque": "son univers en une phrase (valeurs, ambiance)",',
    '  "candidats": [{ "compte": "@nomducompte", "raison": "pourquoi s\'en inspirer, 10 mots max" }]',
    "}",
    "",
    REGLE_FRANCAIS,
    "",
    "## Règles pour les candidats",
    "- 15 comptes Instagram RÉELS et actifs, que tu as vérifiés avec la recherche Google. N'invente jamais un nom de compte.",
    "- Des comptes professionnels (marques, créateurs, commerces) de la MÊME niche ou d'une niche voisine, qui publient des Reels.",
    "- Mélange : 5 grosses références, 5 comptes moyens, 5 petits comptes proches de sa taille (plus faciles à imiter).",
    "- Le nom exact du compte, avec @, sans lien.",
  ].filter((l) => l !== "").join("\n");
}

const texte = (x: unknown, d = "") => (typeof x === "string" ? corrigerFrancais(x.trim()) : d);

export function nettoyerCompte(x: string): string | null {
  const brut = x.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "");
  if (/\s/.test(brut)) return null;
  const t = brut.split(/[/?#]/)[0].toLowerCase();
  return /^[a-z0-9._]{2,30}$/.test(t) ? t : null;
}

export function normaliserNiche(brut: unknown): AnalyseNiche {
  const o = (brut ?? {}) as Record<string, unknown>;
  const vus = new Set<string>();
  const candidats = (Array.isArray(o.candidats) ? o.candidats : []).flatMap((c) => {
    const q = (c ?? {}) as Record<string, unknown>;
    const compte = nettoyerCompte(typeof q.compte === "string" ? q.compte : "");
    if (!compte || vus.has(compte)) return [];
    vus.add(compte);
    return [{ compte, raison: texte(q.raison).slice(0, 120) }];
  }).slice(0, 20);
  return {
    nom_marque: texte(o.nom_marque), activite: texte(o.activite), cible: texte(o.cible), ton: texte(o.ton),
    niche: texte(o.niche, "à préciser"), territoire_marque: texte(o.territoire_marque, "à préciser"), candidats,
  };
}

// Les comptes vérifiés : on garde ceux qui publient (au moins 9 posts), 8 au plus, sans la créatrice elle-même
// Gemini liste d'abord les grosses marques : on mélange les tailles pour que la créatrice
// voie surtout des comptes proches d'elle (plus faciles à imiter), et 2 gros au plus.
// Ex. pour Léa : 3 petits ateliers, 3 comptes moyens, 2 grandes références.
export const SEUIL_GROS = 300_000;
export const SEUIL_PETIT = 30_000;
export function choisirComptes(verifies: { compte: string; abonnes: number; nb_posts: number; raison: string }[], soi: string | null, max = 8) {
  const actifs = verifies.filter((v) => v.nb_posts >= 9 && v.compte !== soi);
  const petits = actifs.filter((v) => v.abonnes < SEUIL_PETIT);
  const moyens = actifs.filter((v) => v.abonnes >= SEUIL_PETIT && v.abonnes < SEUIL_GROS);
  const gros = actifs.filter((v) => v.abonnes >= SEUIL_GROS);
  const choix: typeof actifs = [];
  const prendre = (liste: typeof actifs, n: number) => { for (const v of liste) { if (n <= 0 || choix.length >= max) break; if (!choix.includes(v)) { choix.push(v); n--; } } };
  prendre(petits, 3); prendre(moyens, 3); prendre(gros, 2);
  // pas assez de petits ou de moyens : on complète avec les autres, les gros en dernier
  prendre(moyens, max); prendre(petits, max); prendre(gros, max);
  return choix;
}
