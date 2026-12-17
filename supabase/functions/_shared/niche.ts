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
    "- 30 comptes Instagram qui EXISTENT VRAIMENT et publient encore, que tu as vérifiés avec la recherche Google. Recopie leur nom exact. Ne devine jamais un nom de compte, n'en invente jamais un : mieux vaut moins de comptes que des comptes faux.",
    "- La MÊME niche qu'elle (ou une niche très proche), en français de préférence.",
    "- En priorité : des créateurs et des marques qui parlent face caméra, font des tutos, des avant/après, des routines ou des recettes, avec LEUR PROPRE SON (voix, ambiance) plutôt qu'une musique à la mode.",
    "- Des comptes professionnels (marques, créateurs, commerces) qui publient des Reels régulièrement.",
    "- Surtout des comptes moyens et gros (plus de 10 000 abonnés), et quelques comptes un peu plus petits qu'elle.",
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
  }).slice(0, 30);
  return {
    nom_marque: texte(o.nom_marque), activite: texte(o.activite), cible: texte(o.cible), ton: texte(o.ton),
    niche: texte(o.niche, "à préciser"), territoire_marque: texte(o.territoire_marque, "à préciser"), candidats,
  };
}

// Les comptes vérifiés : on garde ceux qui publient (au moins 9 posts), 12 au plus, sans la créatrice elle-même.
// Seuil de taille : le plus grand de 1 000 abonnés ou 5 % de ses abonnés (un compte de 124 abonnés n'apprend rien
// à Naali, qui en a 138 000 : son seuil est 6 900). S'il en reste moins de 3, on garde quand même les 3 plus gros.
// On prend surtout des moyens et des gros. Ex. pour Léa (2 400 abonnés, seuil 1 000) :
// 6 comptes moyens, 4 grandes références, 2 petits ateliers.
export const SEUIL_GROS = 300_000;
export const SEUIL_PETIT = 30_000;
export const MAX_COMPTES = 12;
export const seuilAbonnes = (mesAbonnes: number | null | undefined) => Math.max(1000, Math.round((mesAbonnes ?? 0) * 0.05));

export function choisirComptes(
  verifies: { compte: string; abonnes: number; nb_posts: number; raison: string }[], soi: string | null,
  mesAbonnes: number | null = null, max = MAX_COMPTES,
) {
  const actifs = verifies.filter((v) => v.nb_posts >= 9 && v.compte !== soi);
  const seuil = seuilAbonnes(mesAbonnes);
  let assez = actifs.filter((v) => v.abonnes >= seuil);
  if (assez.length < 3) {
    // Jamais une niche vide : les 3 plus gros, même sous le seuil
    const plusGros = [...actifs].sort((a, b) => b.abonnes - a.abonnes).slice(0, 3);
    assez = [...assez, ...plusGros.filter((v) => !assez.includes(v))].slice(0, Math.max(3, assez.length));
  }
  const petits = assez.filter((v) => v.abonnes < SEUIL_PETIT);
  const moyens = assez.filter((v) => v.abonnes >= SEUIL_PETIT && v.abonnes < SEUIL_GROS);
  const gros = assez.filter((v) => v.abonnes >= SEUIL_GROS);
  const choix: typeof actifs = [];
  const prendre = (liste: typeof actifs, n: number) => { for (const v of liste) { if (n <= 0 || choix.length >= max) break; if (!choix.includes(v)) { choix.push(v); n--; } } };
  prendre(moyens, 6); prendre(gros, 4); prendre(petits, 2);
  // pas assez dans une taille : on complète avec les autres, les moyens d'abord
  prendre(moyens, max); prendre(gros, max); prendre(petits, max);
  return choix;
}
