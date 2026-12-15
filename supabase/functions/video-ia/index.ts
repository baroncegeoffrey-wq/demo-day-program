// Génère un plan vidéo avec l'IA (Gemini Omni Flash) à partir d'une image ou d'un court clip.
//
// Exemple avec Léa : son plan « gros plan sur le pendentif » est flou. Elle prend une image nette de son rush,
// l'app envoie l'image + la consigne (« la caméra avance doucement vers le pendentif, lumière chaude »),
// et range le clip de 6 s dans ses fichiers, prêt à remplacer le plan.
//
// Appel (avec le jeton de la créatrice) :
//   { post_id, numero?, consigne, image?: { data: base64, mime_type }, video?: { data: base64, mime_type } }
// Réponse : { fichier, url } (lien temporaire 1 h)
// Secret : GEMINI_API_KEY (le compte Google doit avoir la facturation activée : pas d'offre gratuite pour la vidéo)

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLE = Deno.env.get("GEMINI_API_KEY") ?? "";
const MODELE = Deno.env.get("GEMINI_MODELE_VIDEO") ?? "gemini-omni-1.1-flash";
const API = "https://generativelanguage.googleapis.com/v1beta";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const repondre = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

function base64VersOctets(b64: string): Uint8Array {
  const bin = atob(b64);
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return o;
}

// La vidéo de sortie : en ligne (base64) ou par fichier à télécharger
async function lireVideo(rep: Record<string, unknown>): Promise<Uint8Array> {
  const etapes = (rep.steps ?? []) as { type?: string; content?: { type?: string; data?: string; uri?: string }[] }[];
  for (const e of etapes) {
    for (const c of e.content ?? []) {
      if (c.type !== "video") continue;
      if (c.data) return base64VersOctets(c.data);
      if (c.uri) {
        const id = c.uri.split("/files/").pop()!.split(/[?:]/)[0];
        for (let i = 0; i < 30; i++) {
          const f = await (await fetch(`${API}/files/${id}`, { headers: { "x-goog-api-key": CLE } })).json();
          if (f.state === "ACTIVE") break;
          if (f.state === "FAILED") throw new Error("Google n'a pas pu préparer la vidéo.");
          await new Promise((r) => setTimeout(r, 2000));
        }
        const r = await fetch(`${API}/files/${id}:download?alt=media`, { headers: { "x-goog-api-key": CLE } });
        if (!r.ok) throw new Error("Téléchargement de la vidéo impossible : " + r.status);
        return new Uint8Array(await r.arrayBuffer());
      }
    }
  }
  throw new Error("Gemini n'a pas renvoyé de vidéo.");
}

function messageGoogle(texte: string): string {
  try {
    const e = JSON.parse(texte)?.error;
    if (/billing|free tier|quota/i.test(e?.message ?? "")) return "La génération vidéo demande d'activer la facturation sur le compte Google de la clé Gemini.";
    return e?.message ?? texte.slice(0, 300);
  } catch { return texte.slice(0, 300); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!CLE) return repondre(500, { erreur: "Le secret GEMINI_API_KEY manque." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: moi } = await admin.auth.getUser(jeton);
  if (!moi?.user) return repondre(401, { erreur: "Connecte-toi." });

  let corps: { post_id?: string; numero?: number; consigne?: string; image?: { data: string; mime_type: string }; video?: { data: string; mime_type: string } };
  try { corps = await req.json(); } catch { return repondre(400, { erreur: "Requête illisible." }); }
  const { data: post } = await admin.from("post").select("id, creatrice_id").eq("id", corps.post_id ?? "").eq("creatrice_id", moi.user.id).maybeSingle();
  if (!post) return repondre(404, { erreur: "Post introuvable." });
  const consigne = (corps.consigne ?? "").trim().slice(0, 1200);
  if (!consigne) return repondre(400, { erreur: "Dis à l'IA ce que tu veux voir." });

  const parts: unknown[] = [];
  if (corps.image?.data) parts.push({ type: "image", data: corps.image.data, mime_type: corps.image.mime_type || "image/jpeg" });
  if (corps.video?.data) parts.push({ type: "video", data: corps.video.data, mime_type: corps.video.mime_type || "video/mp4" });
  parts.push({ type: "text", text: consigne + " Vertical 9:16, realistic, no text, no logo." });

  const debut = Date.now();
  const r = await fetch(`${API}/interactions`, {
    method: "POST",
    headers: { "x-goog-api-key": CLE, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELE,
      input: parts,
      response_format: { type: "video", aspect_ratio: "9:16", resolution: "720p", delivery: "uri" },
      background: false, store: false, stream: false,
    }),
    signal: AbortSignal.timeout(140_000),
  });
  const texte = await r.text();
  if (!r.ok) return repondre(502, { erreur: messageGoogle(texte), statut_google: r.status });

  try {
    const video = await lireVideo(JSON.parse(texte));
    const fichier = `${post.creatrice_id}/${post.id}/ia-${corps.numero ?? 0}-${Date.now()}.mp4`;
    const { error } = await admin.storage.from("medias").upload(fichier, video, { contentType: "video/mp4", upsert: true });
    if (error) throw new Error("Vidéo générée mais pas enregistrée : " + error.message);
    const { data: lien } = await admin.storage.from("medias").createSignedUrl(fichier, 3600);
    return repondre(200, { fichier, url: lien?.signedUrl, taille: video.length, secondes: Math.round((Date.now() - debut) / 1000) });
  } catch (e) {
    return repondre(502, { erreur: e instanceof Error ? e.message : String(e) });
  }
});
