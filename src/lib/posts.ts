// Côté app : le post d'une idée et ses médias (photos ou vidéos envoyées plan par plan).
//
// Exemple : Léa garde « Lui vs elle ». Elle filme le plan 1 et l'ajoute dans sa carte :
//   1. le post est créé en brouillon (une seule fois par idée, idee_id est unique)
//   2. la vidéo part dans le bucket privé « medias », dans <son id>/<id du post>/plan-1-....mp4
//   3. une ligne media est créée avec ordre = 1 (le numéro du plan)

import type { SupabaseClient } from "@supabase/supabase-js";

export interface Post {
  id: string;
  creatrice_id: string;
  idee_id: string;
  date_publication: string;
  description: string;
  statut: "brouillon" | "programme" | "publie";
  instagram_url: string | null;
  montage?: Record<string, unknown>;     // réglages du montage (voir supabase/functions/_shared/montage.ts)
  audio?: Record<string, unknown> | null; // son Instagram choisi
}

export interface Media {
  id: string;
  post_id: string;
  type: "photo" | "video";
  fichier: string;
  ordre: number;
  created_at?: string;
  url?: string; // lien signé, valable 1 h, ajouté pour l'affichage
}

// Par défaut : le jour prévu de l'idée à 18 h, sinon demain à 18 h (heure du téléphone)
export function dateParDefaut(jourPrevu: string | null): string {
  const d = jourPrevu ? new Date(`${jourPrevu}T18:00:00`) : new Date(Date.now() + 86_400_000);
  if (!jourPrevu) d.setHours(18, 0, 0, 0);
  return d.toISOString();
}

export async function lirePost(sb: SupabaseClient, ideeId: string): Promise<Post | null> {
  const { data } = await sb.from("post").select("*").eq("idee_id", ideeId).maybeSingle();
  return (data as Post | null) ?? null;
}

export async function creerPost(sb: SupabaseClient, idee: { id: string; creatrice_id: string; jour_prevu: string | null }): Promise<Post> {
  const existant = await lirePost(sb, idee.id);
  if (existant) return existant;
  const { data, error } = await sb.from("post")
    .insert({ creatrice_id: idee.creatrice_id, idee_id: idee.id, date_publication: dateParDefaut(idee.jour_prevu) })
    .select("*").single();
  if (error) throw new Error("Impossible de créer le post : " + error.message);
  return data as Post;
}

// Lit les médias d'un post, triés par ordre, avec un lien signé pour les afficher
export async function lireMedias(sb: SupabaseClient, postId: string): Promise<Media[]> {
  const { data } = await sb.from("media").select("*").eq("post_id", postId).order("ordre");
  const medias = (data ?? []) as Media[];
  if (!medias.length) return [];
  const { data: liens } = await sb.storage.from("medias").createSignedUrls(medias.map((m) => m.fichier), 3600);
  return medias.map((m, i) => ({ ...m, url: liens?.[i]?.signedUrl ?? undefined }));
}

// Envoie un fichier dans la carte d'un plan. S'il y avait déjà un média pour ce plan, il est remplacé.
// nom « photo » : une photo à publier telle quelle (déjà en 4:5). nom « plan » : un plan du Reel.
export async function envoyerMedia(sb: SupabaseClient, post: Post, ordre: number, fichier: File, nom: "plan" | "photo" = "plan"): Promise<Media> {
  const type: Media["type"] = fichier.type.startsWith("video") ? "video" : "photo";
  const ext = (fichier.name.split(".").pop() || (type === "video" ? "mp4" : "jpg")).toLowerCase();
  const chemin = `${post.creatrice_id}/${post.id}/${nom}-${ordre}-${Date.now()}.${ext}`;

  const { error: e1 } = await sb.storage.from("medias").upload(chemin, fichier, { contentType: fichier.type || undefined, upsert: false });
  if (e1) throw new Error("Envoi impossible : " + e1.message);

  // On remplace l'ancien média du même plan (ligne et fichier)
  const { data: anciens } = await sb.from("media").select("id, fichier").eq("post_id", post.id).eq("ordre", ordre);
  if (anciens?.length) {
    await sb.from("media").delete().in("id", anciens.map((a) => a.id));
    await sb.storage.from("medias").remove(anciens.map((a) => a.fichier));
  }

  const { data, error } = await sb.from("media").insert({ post_id: post.id, type, fichier: chemin, ordre }).select("*").single();
  if (error) throw new Error("Média envoyé mais pas enregistré : " + error.message);
  return { ...(data as Media), url: URL.createObjectURL(fichier) };
}

const estPhotoAPublier = (m: Media) => m.type === "photo" && /\/photo-[^/]*$/.test(m.fichier);

// Ce post part-il en photo (ou en carrousel), et pas en Reel ?
// Exemple : une idée « photo », ou une idée de Reel pour laquelle Léa a préféré publier 2 photos.
export function estPostPhoto(format: string, medias: Media[]): boolean {
  if (medias.some((m) => m.type === "video")) return false;
  return format !== "reel" || (medias.length > 0 && medias.every(estPhotoAPublier));
}

// Combien de temps chaque photo reste à l'écran dans un diaporama en musique : 8 s au moins en tout, 3 s par photo.
// Exemple : 1 photo = 8 s, 2 photos = 4 s chacune, 5 photos = 3 s chacune.
export const dureePhoto = (nb: number): number => Math.max(3, 8 / Math.max(1, nb));

// Les photos d'un post, dans l'ordre choisi. Elles remplacent tout ce qu'il y avait avant.
export async function envoyerPhotos(sb: SupabaseClient, post: Post, photos: File[]): Promise<void> {
  for (const [i, f] of photos.entries()) await envoyerMedia(sb, post, i + 1, f, "photo");
  const { data: enTrop } = await sb.from("media").select("id, fichier").eq("post_id", post.id).gt("ordre", photos.length);
  if (!enTrop?.length) return;
  const { error } = await sb.from("media").delete().in("id", enTrop.map((m) => m.id));
  if (error) throw new Error("Les anciennes images n'ont pas pu être retirées : " + error.message);
  await sb.storage.from("medias").remove(enTrop.map((m) => m.fichier));
}
