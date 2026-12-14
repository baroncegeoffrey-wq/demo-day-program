// Ce que la fonction « publier-posts » envoie à Instagram, sans réseau (testable).
//
// Exemple avec Léa : son post « Lui vs elle » est programmé jeudi 18 h. Le Reel monté est rangé dans
// medias/<id de Léa>/<id du post>/reel.mp4. À 18 h, on envoie ce fichier en Reel avec sa légende.

export interface MediaPost {
  fichier: string;
  type: "photo" | "video";
  ordre: number;
}

export type Envoi =
  | { genre: "reel"; fichier: string }
  | { genre: "photo"; fichier: string }
  | { genre: "carrousel"; fichiers: { fichier: string; type: "photo" | "video" }[] }
  | { genre: "rien"; raison: string };

export const NOM_REEL = "reel.mp4";

// Choisit quoi publier : le Reel monté s'il existe, sinon la photo, sinon un carrousel (2 à 10 médias)
export function choisirEnvoi(cheminDossier: string, reelExiste: boolean, medias: MediaPost[]): Envoi {
  if (reelExiste) return { genre: "reel", fichier: `${cheminDossier}/${NOM_REEL}` };
  const tries = [...medias].sort((a, b) => a.ordre - b.ordre);
  if (tries.some((m) => m.type === "video")) {
    return { genre: "rien", raison: "Le Reel n'est pas encore monté : ouvre le post dans l'app pour le monter." };
  }
  if (tries.length === 1) return { genre: "photo", fichier: tries[0].fichier };
  if (tries.length >= 2) return { genre: "carrousel", fichiers: tries.slice(0, 10).map((m) => ({ fichier: m.fichier, type: m.type })) };
  return { genre: "rien", raison: "Aucune photo ni vidéo dans ce post." };
}

// Instagram limite la légende à 2 200 caractères et 30 hashtags
export function nettoyerLegende(description: string): string {
  let n = 0;
  const texte = description.replace(/#[\p{L}\p{N}_]+/gu, (t) => (++n <= 30 ? t : ""));
  return texte.trim().slice(0, 2200);
}

// Message clair à partir d'une erreur de l'API Meta
export function messagePublication(texte: string): string {
  try {
    const e = JSON.parse(texte)?.error;
    if (e?.code === 190) return "le jeton Meta a expiré ou n'est pas valide";
    if (e?.code === 10 || e?.code === 200 || /permission/i.test(e?.message ?? "")) {
      return "le jeton Meta n'a pas le droit de publier (il faut la permission instagram_content_publish)";
    }
    if (e?.code === 9 || e?.error_subcode === 2207042) return "limite de publications Instagram atteinte pour aujourd'hui";
    return e?.error_user_msg || e?.message || texte.slice(0, 200);
  } catch {
    return texte.slice(0, 200);
  }
}
