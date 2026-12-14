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
export async function envoyerMedia(sb: SupabaseClient, post: Post, ordre: number, fichier: File): Promise<Media> {
  const type: Media["type"] = fichier.type.startsWith("video") ? "video" : "photo";
  const ext = (fichier.name.split(".").pop() || (type === "video" ? "mp4" : "jpg")).toLowerCase();
  const chemin = `${post.creatrice_id}/${post.id}/plan-${ordre}-${Date.now()}.${ext}`;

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
