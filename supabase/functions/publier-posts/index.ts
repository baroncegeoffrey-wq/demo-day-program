// Program : fonction Supabase « publier-posts »
// Publie sur Instagram les posts programmés dont l'heure est arrivée (le Reel monté, la photo ou le carrousel).
//
// Appel : POST /functions/v1/publier-posts   corps : { "post_id": "<uuid>", "essai": false }
//   - depuis Make ou pg_cron (toutes les 5 minutes), avec la clé secrète du serveur :
//     sans post_id, publie tous les posts « programme » dont date_publication est passée (5 au plus par appel)
//   - depuis l'app, avec le jeton de la créatrice : seulement son post_id, publié tout de suite
//   - "essai": true : ne publie rien, dit seulement ce qui partirait
//
// Étapes pour un post (API Instagram, Content Publishing) :
//   1. lien signé (1 h) vers le fichier du bucket « medias » : Instagram vient le télécharger
//   2. création d'un conteneur (REELS, image ou carrousel) avec la légende
//   3. attente que Meta ait traité la vidéo (status_code = FINISHED)
//   4. media_publish, puis on lit le lien du post
//   5. post.statut = publie, post.instagram_url = le lien
//
// Secrets : META_ACCESS_TOKEN (avec la permission instagram_content_publish), INSTAGRAM_USER_ID, META_GRAPH_VERSION
// Limite de la démo : un seul compte Instagram (celui d'INSTAGRAM_USER_ID). Plus tard : un jeton par créatrice.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { choisirEnvoi, messagePublication, nettoyerLegende, NOM_REEL, type Envoi, type MediaPost } from "../_shared/publication.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

function clesServeur(): string[] {
  const cles = [SERVICE_ROLE];
  try {
    const nouvelles = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    for (const v of Object.values(nouvelles)) if (typeof v === "string") cles.push(v);
  } catch { /* pas de nouvelles clés */ }
  return cles.filter(Boolean);
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const repondre = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function meta(chemin: string, params: Record<string, string>, methode: "GET" | "POST" = "POST") {
  const url = new URL(`${GRAPH}/${chemin}`);
  const init: RequestInit = { method: methode, headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(30_000) };
  if (methode === "GET") Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  else init.body = new URLSearchParams(params);
  const r = await fetch(url, init);
  const texte = await r.text();
  if (!r.ok) throw new Error(messagePublication(texte));
  return JSON.parse(texte);
}

// Attend que Meta ait traité le conteneur (une vidéo prend de 10 s à 1 min)
async function attendre(conteneur: string) {
  for (let i = 0; i < 24; i++) {
    const { status_code } = await meta(conteneur, { fields: "status_code" }, "GET");
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error("Instagram n'a pas pu traiter la vidéo (format ou taille).");
    await pause(5000);
  }
  throw new Error("Instagram traite encore la vidéo : on réessaiera au prochain passage.");
}

async function lien(admin: SupabaseClient, fichier: string): Promise<string> {
  const { data, error } = await admin.storage.from("medias").createSignedUrl(fichier, 3600);
  if (error || !data?.signedUrl) throw new Error("Fichier introuvable dans le bucket : " + fichier);
  return data.signedUrl;
}

async function publierEnvoi(admin: SupabaseClient, envoi: Envoi, legende: string): Promise<string> {
  let conteneur: string;
  if (envoi.genre === "reel") {
    ({ id: conteneur } = await meta(`${IG_USER_ID}/media`, { media_type: "REELS", video_url: await lien(admin, envoi.fichier), caption: legende, share_to_feed: "true" }));
  } else if (envoi.genre === "photo") {
    ({ id: conteneur } = await meta(`${IG_USER_ID}/media`, { image_url: await lien(admin, envoi.fichier), caption: legende }));
  } else if (envoi.genre === "carrousel") {
    const enfants: string[] = [];
    for (const f of envoi.fichiers) {
      const p: Record<string, string> = f.type === "video"
        ? { media_type: "VIDEO", video_url: await lien(admin, f.fichier), is_carousel_item: "true" }
        : { image_url: await lien(admin, f.fichier), is_carousel_item: "true" };
      const { id } = await meta(`${IG_USER_ID}/media`, p);
      enfants.push(id);
    }
    ({ id: conteneur } = await meta(`${IG_USER_ID}/media`, { media_type: "CAROUSEL", children: enfants.join(","), caption: legende }));
  } else {
    throw new Error(envoi.raison);
  }
  await attendre(conteneur);
  const { id: mediaId } = await meta(`${IG_USER_ID}/media_publish`, { creation_id: conteneur });
  const { permalink } = await meta(mediaId, { fields: "permalink" }, "GET");
  return permalink as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });

  let corps: { post_id?: string; essai?: boolean };
  try { corps = await req.json(); } catch { corps = {}; }
  const essai = corps.essai === true;
  if (!essai && (!META_TOKEN || !IG_USER_ID)) return repondre(500, { erreur: "Les secrets META_ACCESS_TOKEN et INSTAGRAM_USER_ID doivent être définis." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

  // Qui appelle ? Le serveur publie ce qui est dû ; une créatrice publie seulement son post, maintenant.
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let requete = admin.from("post").select("id, creatrice_id, description, statut, date_publication");
  if (clesServeur().includes(jeton)) {
    requete = corps.post_id
      ? requete.eq("id", corps.post_id)
      : requete.eq("statut", "programme").lte("date_publication", new Date().toISOString()).order("date_publication").limit(5);
  } else {
    const { data, error } = await admin.auth.getUser(jeton);
    if (error || !data.user) return repondre(401, { erreur: "Connecte-toi pour publier." });
    if (!corps.post_id) return repondre(400, { erreur: "post_id manquant." });
    requete = requete.eq("id", corps.post_id).eq("creatrice_id", data.user.id);
  }

  const { data: posts, error } = await requete;
  if (error) return repondre(500, { erreur: error.message });
  if (!posts?.length) return repondre(200, { publies: [], message: "Rien à publier pour l'instant." });

  const resultats = [];
  for (const post of posts) {
    if (post.statut === "publie") { resultats.push({ post_id: post.id, ok: true, deja: true }); continue; }
    try {
      const dossier = `${post.creatrice_id}/${post.id}`;
      const [{ data: fichiers }, { data: medias }] = await Promise.all([
        admin.storage.from("medias").list(dossier, { search: NOM_REEL }),
        admin.from("media").select("fichier, type, ordre").eq("post_id", post.id),
      ]);
      const envoi = choisirEnvoi(dossier, !!fichiers?.some((f) => f.name === NOM_REEL), (medias ?? []) as MediaPost[]);
      const legende = nettoyerLegende(post.description ?? "");
      if (essai) { resultats.push({ post_id: post.id, ok: envoi.genre !== "rien", envoi, legende }); continue; }

      const url = await publierEnvoi(admin, envoi, legende);
      await admin.from("post").update({ statut: "publie", instagram_url: url }).eq("id", post.id);
      resultats.push({ post_id: post.id, ok: true, instagram_url: url });
    } catch (e) {
      resultats.push({ post_id: post.id, ok: false, erreur: e instanceof Error ? e.message : String(e) });
    }
  }
  return repondre(200, { essai, publies: resultats });
});
