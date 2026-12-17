// Program : fonction Supabase « publier-posts »
// Publie sur Instagram les posts programmés dont l'heure est arrivée (le Reel monté, la photo ou le carrousel).
//
// Appel : POST /functions/v1/publier-posts   corps : { "post_id": "<uuid>", "essai": false }
//   - depuis Make ou pg_cron (toutes les 5 minutes), avec la clé secrète du serveur :
//     sans post_id, publie tous les posts « programme » dont date_publication est passée (5 au plus par appel)
//   - depuis l'app, avec le jeton de la créatrice : seulement son post_id, publié tout de suite
//   - dans tous les cas, seul un post « programme » part : jamais un brouillon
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
import { choisirEnvoi, configurationAudio, messagePublication, nettoyerLegende, NOM_REEL, versSon, type Envoi, type MediaPost } from "../_shared/publication.ts";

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

// La clé du serveur (Make, pg_cron) ? On compare d'abord aux clés connues. Si la clé collée dans Make
// est une clé service_role valide mais différente de celle que voit la fonction (cas rencontré le 15/12),
// on la vérifie auprès de Supabase : seule une vraie clé service_role a le droit de lister les comptes.
async function estCleServeur(jeton: string): Promise<boolean> {
  if (!jeton) return false;
  if (clesServeur().includes(jeton)) return true;
  try {
    const role = JSON.parse(atob(jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
    if (role !== "service_role") return false;
    const essai = createClient(SUPABASE_URL, jeton, { auth: { persistSession: false } });
    const { error } = await essai.auth.admin.listUsers({ page: 1, perPage: 1 });
    return !error;
  } catch {
    return false;
  }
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

async function publierEnvoi(admin: SupabaseClient, envoi: Envoi, legende: string, audio: string | null): Promise<string> {
  let conteneur: string;
  if (envoi.genre === "reel") {
    const p: Record<string, string> = { media_type: "REELS", video_url: await lien(admin, envoi.fichier), caption: legende, share_to_feed: "true" };
    if (audio) p.audio_configuration = audio;
    ({ id: conteneur } = await meta(`${IG_USER_ID}/media`, p));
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

  let corps: { post_id?: string; essai?: boolean; action?: string; recherche?: string; type?: string };
  try { corps = await req.json(); } catch { corps = {}; }
  const essai = corps.essai === true;

  // Mode « diagnostic » : état du jeton Meta (présent, valide, permissions), sans jamais l'afficher en entier
  if (corps.action === "diagnostic") {
    const jetonDiag = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!(await estCleServeur(jetonDiag))) {
      const adminDiag = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
      const { data, error } = await adminDiag.auth.getUser(jetonDiag);
      if (error || !data.user) return repondre(401, { erreur: "Connecte-toi." });
    }
    const appId = Deno.env.get("META_APP_ID") ?? "", appSecret = Deno.env.get("META_APP_SECRET") ?? "";
    const rapport: Record<string, unknown> = { jeton_present: !!META_TOKEN, longueur: META_TOKEN.length, debut: META_TOKEN.slice(0, 4), instagram_user_id: IG_USER_ID, version: GRAPH_VERSION };
    try {
      const r = await fetch(`${GRAPH}/me?fields=id,name`, { headers: { Authorization: `Bearer ${META_TOKEN}` } });
      const j = await r.json();
      rapport.moi = j.error ? { erreur: j.error.message, code: j.error.code, sous_code: j.error.error_subcode } : j;
    } catch (e) { rapport.moi = String(e); }
    if (appId && appSecret) {
      try {
        const u = new URL(`${GRAPH}/debug_token`);
        u.searchParams.set("input_token", META_TOKEN);
        u.searchParams.set("access_token", `${appId}|${appSecret}`);
        const d = (await (await fetch(u)).json())?.data ?? {};
        rapport.debug = {
          valide: d.is_valid, type: d.type, app_id: d.app_id, app_attendue: appId, application: d.application,
          expire_le: d.expires_at ? new Date(d.expires_at * 1000).toISOString() : "jamais",
          acces_donnees_jusquau: d.data_access_expires_at ? new Date(d.data_access_expires_at * 1000).toISOString() : null,
          autorisations: d.scopes, erreur: d.error?.message, sous_code: d.error?.subcode,
        };
      } catch (e) { rapport.debug = String(e); }
    }
    return repondre(200, rapport);
  }

  // Mode « sons » : les sons Instagram (tendance, ou une recherche) pour choisir la musique du Reel
  if (corps.action === "sons") {
    if (!META_TOKEN || !IG_USER_ID) return repondre(500, { erreur: "Les secrets META_ACCESS_TOKEN et INSTAGRAM_USER_ID doivent être définis." });
    const jetonSons = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const adminSons = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
    if (!(await estCleServeur(jetonSons))) {
      const { data, error } = await adminSons.auth.getUser(jetonSons);
      if (error || !data.user) return repondre(401, { erreur: "Connecte-toi pour chercher une musique." });
    }
    const types = corps.type === "original_sound" ? ["original_sound"] : corps.type === "music" ? ["music"] : ["music", "original_sound"];
    try {
      const listes = await Promise.all(types.map((t) => {
        const p: Record<string, string> = { audio_type: t, user_id: IG_USER_ID };
        if (corps.recherche?.trim()) p.search_query = corps.recherche.trim().slice(0, 60);
        return meta("ig_audio", p, "GET").then((j) => (j?.audio ?? []) as Record<string, unknown>[]);
      }));
      return repondre(200, { sons: listes.flat().slice(0, 20).map(versSon) });
    } catch (e) {
      return repondre(502, { erreur: e instanceof Error ? e.message : String(e) });
    }
  }
  if (!essai && (!META_TOKEN || !IG_USER_ID)) return repondre(500, { erreur: "Les secrets META_ACCESS_TOKEN et INSTAGRAM_USER_ID doivent être définis." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

  // Qui appelle ? Le serveur publie ce qui est dû ; une créatrice publie seulement son post, maintenant.
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let requete = admin.from("post").select("id, creatrice_id, description, statut, date_publication, audio");
  if (await estCleServeur(jeton)) {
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
    // Un brouillon ne part jamais, même si on donne son post_id : Léa doit avoir touché « Programmer »
    if (post.statut !== "programme") { resultats.push({ post_id: post.id, ok: false, erreur: "Ce post est un brouillon : programme-le avant de le publier." }); continue; }
    try {
      const dossier = `${post.creatrice_id}/${post.id}`;
      const [{ data: fichiers }, { data: medias }] = await Promise.all([
        admin.storage.from("medias").list(dossier, { search: NOM_REEL }),
        admin.from("media").select("fichier, type, ordre").eq("post_id", post.id),
      ]);
      const envoi = choisirEnvoi(dossier, !!fichiers?.some((f) => f.name === NOM_REEL), (medias ?? []) as MediaPost[]);
      const legende = nettoyerLegende(post.description ?? "");
      const audio = configurationAudio(post.audio);
      if (essai) { resultats.push({ post_id: post.id, ok: envoi.genre !== "rien", envoi, legende, audio }); continue; }

      const url = await publierEnvoi(admin, envoi, legende, audio);
      await admin.from("post").update({ statut: "publie", instagram_url: url }).eq("id", post.id);
      resultats.push({ post_id: post.id, ok: true, instagram_url: url });
    } catch (e) {
      resultats.push({ post_id: post.id, ok: false, erreur: e instanceof Error ? e.message : String(e) });
    }
  }
  return repondre(200, { essai, publies: resultats });
});
