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

// ---------- La musique (API Audio d'Instagram) ----------

export interface Son {
  id: string;
  titre: string;
  artiste: string | null;     // musique : l'artiste ; son original : @le compte
  apercu: string | null;      // extrait temporaire (environ 1,5 jour), parfois absent
  pochette: string | null;
  duree_s: number | null;
  type: "music" | "original_sound";
}

export function versSon(a: Record<string, unknown>): Son {
  const original = String(a.audio_type ?? "") === "original_sound" || !!a.ig_username;
  const s = (x: unknown) => (typeof x === "string" && x ? x : null);
  return {
    id: String(a.audio_id ?? a.id ?? ""),
    titre: s(a.title) ?? (original ? "Son original" : "Sans titre"),
    artiste: original ? (s(a.ig_username) ? "@" + a.ig_username : null) : s(a.display_artist),
    apercu: s(a.download_url),
    pochette: s(a.cover_artwork_thumbnail_uri) ?? s(a.cover_artwork_thumbnail_url) ?? s(a.profile_picture_url),
    duree_s: typeof a.duration_in_ms === "number" ? Math.round(a.duration_in_ms / 1000) : null,
    type: original ? "original_sound" : "music",
  };
}

// post.audio → paramètre audio_configuration du conteneur Reel (texte JSON), ou null sans musique
export function configurationAudio(audio: unknown): string | null {
  const a = (audio ?? {}) as Record<string, unknown>;
  const id = typeof a.id === "string" ? a.id.trim() : "";
  if (!/^\d+$/.test(id)) return null;
  if (a.integre === true) return null; // la musique est déjà mixée dans la vidéo montée : pas de double son
  const vol = (x: unknown, d: number) => Math.round(Math.min(100, Math.max(0, typeof x === "number" ? x : d)));
  return JSON.stringify({ audio_id: id, audio_volume: vol(a.volume_son, 80), video_volume: vol(a.volume_video, 40) });
}
