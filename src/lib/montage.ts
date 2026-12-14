// Le montage automatique : le Reel est fabriqué dans le téléphone (Remotion + WebCodecs),
// puis envoyé dans le bucket « medias » à côté des clips : <id créatrice>/<id du post>/reel.mp4.
// Pas de serveur de montage, pas de clé : licence Remotion gratuite (équipe de 3 personnes au plus).
//
// Exemple : Léa a ajouté ses 3 clips. L'écran du post monte le Reel tout seul (environ 20 s),
// le montre, et c'est ce fichier qui partira sur Instagram.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Post } from "@/lib/posts";
import { ReelComposition, dureeReel, FPS, LARGEUR, HAUTEUR, type ReelProps } from "@/components/reel/ReelComposition";

export const cheminReel = (post: Pick<Post, "id" | "creatrice_id">) => `${post.creatrice_id}/${post.id}/reel.mp4`;

export interface ReelMonte {
  url: string;
  fait_le: string; // date du dernier montage
}

// Le Reel déjà monté de ce post, s'il existe
export async function lireReel(sb: SupabaseClient, post: Pick<Post, "id" | "creatrice_id">): Promise<ReelMonte | null> {
  const { data } = await sb.storage.from("medias").list(`${post.creatrice_id}/${post.id}`, { search: "reel.mp4" });
  const f = data?.find((x) => x.name === "reel.mp4");
  if (!f) return null;
  const { data: lien } = await sb.storage.from("medias").createSignedUrl(cheminReel(post), 3600);
  if (!lien?.signedUrl) return null;
  const fait = f.updated_at || f.created_at || new Date().toISOString();
  return { url: `${lien.signedUrl}&v=${encodeURIComponent(fait)}`, fait_le: fait };
}

// Le téléphone sait-il monter ? (il faut WebCodecs : Chrome, Edge, Safari récent)
export async function peutMonter(): Promise<{ ok: boolean; raison: string | null }> {
  try {
    const { canRenderMediaOnWeb } = await import("@remotion/web-renderer");
    const r = await canRenderMediaOnWeb({ container: "mp4", videoCodec: "h264", audioCodec: "aac", width: LARGEUR, height: HAUTEUR });
    return { ok: r.canRender, raison: r.canRender ? null : r.issues.filter((i) => i.severity === "error").map((i) => i.message).join(" ") };
  } catch (e) {
    return { ok: false, raison: (e as Error).message };
  }
}

// Monte le Reel et renvoie le fichier MP4 (H.264 + AAC, le format qu'Instagram accepte)
export async function monterReel(props: ReelProps, surProgres: (p: number) => void, signal?: AbortSignal): Promise<Blob> {
  const { renderMediaOnWeb } = await import("@remotion/web-renderer");
  const rendu = await renderMediaOnWeb({
    composition: {
      id: "reel",
      component: ReelComposition,
      width: LARGEUR,
      height: HAUTEUR,
      fps: FPS,
      durationInFrames: dureeReel(props.plans),
      defaultProps: props,
    },
    inputProps: props,
    container: "mp4",
    videoCodec: "h264",
    audioCodec: "aac",
    videoBitrate: "high",
    signal: signal ?? null,
    onProgress: (p) => surProgres(Math.min(1, p.progress)),
  });
  return rendu.getBlob();
}

// Range le Reel monté dans le bucket (remplace l'ancien)
export async function envoyerReel(sb: SupabaseClient, post: Pick<Post, "id" | "creatrice_id">, fichier: Blob): Promise<void> {
  const { error } = await sb.storage.from("medias").upload(cheminReel(post), fichier, { contentType: "video/mp4", upsert: true });
  if (error) throw new Error("Le Reel est monté mais pas enregistré : " + error.message);
}
