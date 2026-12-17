// Program : fonction Supabase « couper-prise »
// Regarde la vidéo que la créatrice a filmée d'une traite et rend les passages : un par exercice, sans les temps morts.
//
// Appel : POST /functions/v1/couper-prise   corps : { "media_id": "<uuid>", "duree_s": 41.2 }
//   avec le jeton de la créatrice connectée : seulement ses vidéos. N'enregistre rien : l'app range le résultat
//   dans post.montage.coupes, et la créatrice peut le corriger.
//   -> { passages: [{ debut_s, fin_s, nom, garde }] }
//
// Secret : GEMINI_API_KEY (le même que generer-aides).

import { createClient } from "npm:@supabase/supabase-js@2";
import { appelerGemini, deposerFichier, GEMINI_API_KEY, GeminiSature } from "../_shared/gemini.ts";
import { construirePromptCoupes, normaliserPassages, SCHEMA_COUPES } from "../_shared/coupes.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TAILLE_MAX = 50 * 1024 * 1024;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const repondre = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!GEMINI_API_KEY) return repondre(500, { erreur: "La clé de l'IA n'est pas installée." });

  let corps: { media_id?: string; duree_s?: number };
  try { corps = await req.json(); } catch { return repondre(400, { erreur: "Corps JSON attendu : { media_id }." }); }
  if (!corps.media_id) return repondre(400, { erreur: "media_id manquant." });
  const duree = Number(corps.duree_s) > 0 ? Number(corps.duree_s) : null;

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: qui, error: eQui } = await admin.auth.getUser(jeton);
  if (eQui || !qui?.user) return repondre(401, { erreur: "Connecte-toi pour découper ta vidéo." });

  // La vidéo est-elle bien à elle ?
  const { data: media } = await admin.from("media").select("type, fichier, post_id").eq("id", corps.media_id).maybeSingle();
  const { data: post } = media ? await admin.from("post").select("creatrice_id").eq("id", media.post_id).maybeSingle() : { data: null };
  if (!media || post?.creatrice_id !== qui.user.id || !media.fichier.startsWith(`${qui.user.id}/`)) return repondre(404, { erreur: "Vidéo introuvable." });
  if (media.type !== "video") return repondre(400, { erreur: "Ce plan est une photo." });

  try {
    // Un lien temporaire plutôt que download() : la vidéo (jusqu'à 50 Mo) n'est qu'une seule fois en mémoire
    const { data: lien } = await admin.storage.from("medias").createSignedUrl(media.fichier, 300);
    const r = lien?.signedUrl ? await fetch(lien.signedUrl, { signal: AbortSignal.timeout(30_000) }) : null;
    if (!r?.ok) return repondre(404, { erreur: "Vidéo introuvable." });
    if (Number(r.headers.get("content-length") ?? "0") > TAILLE_MAX) { await r.body?.cancel(); return repondre(413, { erreur: "Ta vidéo est trop lourde pour être découpée." }); }
    const mime = (r.headers.get("content-type") || "video/mp4").split(";")[0];
    const uri = await deposerFichier(new Uint8Array(await r.arrayBuffer()), mime, 60_000);
    if (!uri) return repondre(503, { erreur: "La vidéo n'a pas pu être analysée. Réessaie dans une minute." });
    // 4 images par seconde : assez pour trouver le changement d'exercice au quart de seconde
    const brut = await appelerGemini(
      [{ file_data: { mime_type: mime, file_uri: uri }, video_metadata: { fps: 4 } }, { text: construirePromptCoupes(duree) }],
      SCHEMA_COUPES, { temperature: 0, budgetMs: 70_000 },
    );
    const texte = brut.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    return repondre(200, { passages: normaliserPassages(JSON.parse(texte), duree) });
  } catch (e) {
    console.warn("couper-prise :", e instanceof Error ? e.message : e);
    return repondre(e instanceof GeminiSature ? 503 : 502, { erreur: "L'analyse de ta vidéo n'a pas marché. Réessaie dans une minute." });
  }
});
