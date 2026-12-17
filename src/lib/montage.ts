// Le montage automatique : le Reel est fabriqué dans le téléphone (Remotion + WebCodecs),
// puis envoyé dans le bucket « medias » à côté des clips : <id créatrice>/<id du post>/reel.mp4.
// Pas de serveur de montage, pas de clé : licence Remotion gratuite (équipe de 3 personnes au plus).
//
// Exemple : Léa a ajouté ses 3 clips. L'écran du post monte le Reel tout seul (environ 20 s),
// le montre, et c'est ce fichier qui partira sur Instagram.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Post } from "@/lib/posts";
import { FONCTION_AIDES, messageErreur, sansNomIA } from "@/lib/aides";
import { normaliserReglages, type PlanPourRetouche, type Reglages } from "../../supabase/functions/_shared/montage";
import type { Son } from "../../supabase/functions/_shared/publication";
import { ReelComposition, dureeReel, FPS, LARGEUR, HAUTEUR, type ReelProps } from "@/components/reel/ReelComposition";
import { normaliserPassages, normaliserRythme, type Creneau, type Passage } from "../../supabase/functions/_shared/coupes";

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

// ---------- Le secours : monter dans le téléphone ----------
// Il sert quand le serveur de montage refuse. Exemple du 17/12 : quota gratuit de Vercel épuisé (erreur 402),
// et un Android qui ne sait pas écrire le H.264 « High » demandé par défaut : aucun Reel ne sortait.
// On cherche donc un format que CE téléphone sait écrire, du meilleur au plus simple.

const FORMATS_H264 = [
  { echelle: 1, codecs: ["avc1.640028", "avc1.4d0028", "avc1.42e028", "avc1.420028"] },      // 1080 × 1920
  { echelle: 2 / 3, codecs: ["avc1.64001f", "avc1.4d001f", "avc1.42e01f", "avc1.42001f"] },  // 720 × 1280, accepté par Instagram
];

async function choisirFormat(): Promise<{ codec: string; echelle: number; debit: number } | null> {
  if (typeof VideoEncoder === "undefined") return null;
  // Sur un téléphone, 720p d'abord : deux fois moins de calcul, donc moins d'attente et moins de plantages
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  for (const f of mobile ? [...FORMATS_H264].reverse() : FORMATS_H264) {
    const debit = f.echelle === 1 ? 8_000_000 : 5_000_000;
    for (const codec of f.codecs) {
      const r = await VideoEncoder.isConfigSupported({ codec, width: LARGEUR * f.echelle, height: HAUTEUR * f.echelle, bitrate: debit, framerate: FPS }).catch(() => null);
      if (r?.supported) return { codec, echelle: f.echelle, debit };
    }
  }
  return null;
}

// Le moteur de Remotion demande toujours le H.264 « High ». Pendant le montage, on lui donne le format choisi.
async function avecFormat<T>(codec: string, travail: () => Promise<T>): Promise<T> {
  const { configure } = VideoEncoder.prototype, { isConfigSupported } = VideoEncoder;
  const adapter = (c: VideoEncoderConfig) => (c.codec.startsWith("avc1.") ? { ...c, codec } : c);
  VideoEncoder.prototype.configure = function (c) { return configure.call(this, adapter(c)); };
  VideoEncoder.isConfigSupported = (c) => isConfigSupported.call(VideoEncoder, adapter(c));
  try { return await travail(); }
  finally { VideoEncoder.prototype.configure = configure; VideoEncoder.isConfigSupported = isConfigSupported; }
}

// Le téléphone sait-il monter ? (il faut WebCodecs : Chrome, Edge, Safari récent)
export async function peutMonter(): Promise<{ ok: boolean; raison: string | null }> {
  try {
    const f = await choisirFormat();
    if (!f) return { ok: false, raison: "Ce téléphone ne sait pas créer de vidéo." };
    const { canRenderMediaOnWeb } = await import("@remotion/web-renderer");
    const r = await avecFormat(f.codec, () => canRenderMediaOnWeb({ container: "mp4", videoCodec: "h264", audioCodec: "aac", width: LARGEUR * f.echelle, height: HAUTEUR * f.echelle, videoBitrate: f.debit }));
    return { ok: r.canRender, raison: r.canRender ? null : r.issues.filter((i) => i.severity === "error").map((i) => i.message).join(" ") };
  } catch (e) {
    return { ok: false, raison: (e as Error).message };
  }
}

// Monte le Reel et renvoie le fichier MP4 (H.264 + AAC, le format qu'Instagram accepte)
export async function monterReel(props: ReelProps, surProgres: (p: number) => void, signal?: AbortSignal): Promise<Blob> {
  const f = await choisirFormat();
  if (!f) throw new Error("Ce téléphone ne sait pas créer de vidéo.");
  const { renderMediaOnWeb } = await import("@remotion/web-renderer");
  return avecFormat(f.codec, async () => {
    const rendu = await renderMediaOnWeb({
      composition: {
        id: "reel",
        component: ReelComposition,
        width: LARGEUR,
        height: HAUTEUR,
        fps: FPS,
        durationInFrames: dureeReel(props.plans, props.reglages, props.style),
        defaultProps: props,
      },
      inputProps: props,
      container: "mp4",
      videoCodec: "h264",
      audioCodec: "aac",
      videoBitrate: f.debit,
      scale: f.echelle,
      signal: signal ?? null,
      onProgress: (p) => surProgres(Math.min(1, p.progress)),
    });
    return rendu.getBlob();
  });
}

// Monte le Reel sur le serveur (Vercel Sandbox) : rendu fluide, même sur un vieux téléphone.
// Le serveur range lui-même reel.mp4 dans les fichiers de la créatrice. En cas de souci, l.app monte dans le téléphone (voir MonteurReel).
export async function monterSurServeur(sb: SupabaseClient, postId: string, props: ReelProps, images: number, // images : durée du Reel, pour le partager entre les machines
  surEtape: (texte: string, progres: number) => void): Promise<void> {
  const { data } = await sb.auth.getSession();
  const jeton = data.session?.access_token;
  if (!jeton) throw new Error("Connecte-toi pour monter ton Reel.");
  const r = await fetch("/api/montage", {
    method: "POST",
    headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
    body: JSON.stringify({ post_id: postId, props, images }),
  });
  if (!r.ok || !r.body) {
    const corps = await r.json().catch(() => null);
    throw new Error(corps?.erreur ?? `Le serveur de montage a répondu ${r.status}.`);
  }
  const lecteur = r.body.getReader();
  const decodeur = new TextDecoder();
  let reste = "";
  for (;;) {
    const { value, done } = await lecteur.read();
    if (done) break;
    reste += decodeur.decode(value, { stream: true });
    const blocs = reste.split("\n\n");
    reste = blocs.pop() ?? "";
    for (const b of blocs) {
      const ligne = b.split("\n").find((l) => l.startsWith("data: "));
      if (!ligne) continue;
      const m = JSON.parse(ligne.slice(6)) as { type: string; texte?: string; progres?: number; message?: string };
      if (m.type === "etape") surEtape(m.texte ?? "", m.progres ?? 0);
      if (m.type === "erreur") throw new Error(m.message ?? "Le montage a échoué.");
      if (m.type === "fini") return;
    }
  }
  throw new Error("La connexion au serveur de montage s'est coupée.");
}

// Range le Reel monté dans le bucket (remplace l'ancien)
export async function envoyerReel(sb: SupabaseClient, post: Pick<Post, "id" | "creatrice_id">, fichier: Blob): Promise<void> {
  const { error } = await sb.storage.from("medias").upload(cheminReel(post), fichier, { contentType: "video/mp4", upsert: true });
  if (error) throw new Error("Le Reel est monté mais pas enregistré : " + error.message);
}

// ---------- Réglages, retouche à la voix et musique ----------

export type { Son };

// id « original » = le son de la vidéo d'origine ; id « aucun » = sans musique (choix fait)
export interface Audio extends Partial<Son> { id: string; volume_son?: number; volume_video?: number; integre?: boolean; debut_s?: number }

// Le choix de la créatrice, prêt à ranger dans post.audio (null = sans musique).
// integre : la musique est mixée dans la vidéo montée (Instagram ne la rajoute pas une 2e fois)
export function audioChoisi(son: Son | null, debutOriginal = 0): Audio {
  return son
    ? { ...son, volume_son: 80, volume_video: 40, integre: true, ...(son.id === "original" ? { apercu: null, debut_s: debutOriginal } : {}) }
    : { id: "aucun", titre: "Sans musique", integre: true };
}

const erreurDe = async (e: unknown) => new Error(await messageErreur(e));

// Les réglages enregistrés dans post.montage, et la date de leur dernière modification
export function lireReglages(montage: unknown): { reglages: Reglages; maj: string | null } {
  const o = (montage ?? {}) as Record<string, unknown>;
  return { reglages: normaliserReglages(o), maj: typeof o.maj === "string" ? o.maj : null };
}

export async function enregistrerReglages(sb: SupabaseClient, postId: string, reglages: Reglages): Promise<string> {
  const maj = new Date().toISOString();
  const { error } = await sb.from("post").update({ montage: { ...reglages, maj } }).eq("id", postId);
  if (error) throw new Error("Réglages pas enregistrés : " + error.message);
  return maj;
}

// La créatrice dit ce qu'elle veut changer : Gemini rend les nouveaux réglages
export async function retoucher(sb: SupabaseClient, ideeId: string, consigne: string, reglages: Reglages, plans: PlanPourRetouche[], musique: string | null):
  Promise<{ reglages: Reglages; musique: string | null; reponse: string }> {
  const { data, error } = await sb.functions.invoke(FONCTION_AIDES, { body: { idee_id: ideeId, action: "retouche", consigne, reglages, plans, musique } });
  if (error) throw await erreurDe(error);
  if (data?.erreur) throw new Error(sansNomIA(data.erreur));
  return { reglages: normaliserReglages(data.reglages), musique: data.musique ?? null, reponse: data.reponse ?? "C'est fait." };
}

// Une prise filmée d'une traite : où couper ? (fonction couper-prise : l'IA regarde la vidéo de la créatrice)
// Si la fonction n'est pas installée ou ne répond pas en 2 minutes, on lève une erreur : le montage se fait alors sans coupe.
export async function chercherCoupes(sb: SupabaseClient, mediaId: string, duree: number, source: string | null): Promise<{ passages: Passage[]; rythme: Creneau[] }> {
  const tropLong = new Promise<never>((_, non) => setTimeout(() => non(new Error("trop long")), 120_000));
  const { data, error } = await Promise.race([sb.functions.invoke("couper-prise", { body: { media_id: mediaId, duree_s: duree, ...(source ? { source_url: source } : {}) } }), tropLong]);
  if (error) throw await erreurDe(error);
  return { passages: normaliserPassages(data, duree), rythme: normaliserRythme(data?.rythme) };
}

// Les sons Instagram : tendance (sans recherche), ou une recherche
export async function chercherSons(sb: SupabaseClient, recherche?: string, type?: "music" | "original_sound"): Promise<Son[]> {
  const { data, error } = await sb.functions.invoke("publier-posts", { body: { action: "sons", recherche, type } });
  if (error) throw await erreurDe(error);
  if (data?.erreur) throw new Error(sansNomIA(data.erreur));
  return (data?.sons ?? []) as Son[];
}

export async function enregistrerAudio(sb: SupabaseClient, postId: string, audio: Audio | null): Promise<void> {
  const { error } = await sb.from("post").update({ audio }).eq("id", postId);
  if (error) throw new Error("Musique pas enregistrée : " + error.message);
}
