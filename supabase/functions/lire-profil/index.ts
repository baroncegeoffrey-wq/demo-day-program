// Program : fonction Supabase « lire-profil » (page Profil)
//
// Lecture seule : elle n'écrit rien en base. Elle donne à la page Profil les vrais chiffres Instagram
// de la créatrice et de ses comptes de référence.
//
// Appel depuis l'app, avec le jeton de la créatrice :
//   POST /functions/v1/lire-profil   corps : {}
//
// Réponse :
//   {
//     compte: { username, abonnes, nb_posts, engagement, photo_profil, medias: [{ type, image, jaime, commentaires, legende, date, lien }] } | null,
//     references: [{ username, abonnes, photo_profil }]   (4 au plus)
//   }
//
// Exemple avec Léa (@atelierlea, compte pro) : 1 240 abonnés, 86 posts, 4,9 % d'engagement
// (moyenne des j'aime + commentaires de ses 12 derniers posts, divisée par ses abonnés),
// et les vignettes de ses derniers posts pour la carte « Ton univers visuel ».
//
// Si son compte est celui relié au jeton Meta (cas de la démo @magwear), on lit le compte directement.
// Sinon on passe par Business Discovery (il faut un compte pro ou créateur).
//
// Secrets : META_ACCESS_TOKEN, INSTAGRAM_USER_ID, META_GRAPH_VERSION

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH = `https://graph.facebook.com/${Deno.env.get("META_GRAPH_VERSION") ?? "v25.0"}`;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const repondre = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

const MEDIAS = "media.limit(12){media_type,media_url,thumbnail_url,like_count,comments_count,caption,timestamp,permalink}";
const CHAMPS = `username,followers_count,media_count,profile_picture_url,${MEDIAS}`;

interface MediaMeta {
  media_type?: string; media_url?: string; thumbnail_url?: string; like_count?: number; comments_count?: number;
  caption?: string; timestamp?: string; permalink?: string;
}
interface CompteMeta {
  username?: string; followers_count?: number; media_count?: number; profile_picture_url?: string; media?: { data?: MediaMeta[] };
}

async function graph(chemin: string, champs: string): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch(`${GRAPH}/${chemin}?fields=${encodeURIComponent(champs)}`, {
      headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(15_000),
    });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

const nettoyer = (c: string | null | undefined) => (c ?? "").trim().replace(/^@/, "").toLowerCase() || null;

function mettreEnForme(c: CompteMeta) {
  const medias = (c.media?.data ?? []).map((m) => ({
    type: m.media_type === "VIDEO" ? "video" : m.media_type === "CAROUSEL_ALBUM" ? "carrousel" : "photo",
    image: m.media_type === "VIDEO" ? (m.thumbnail_url ?? null) : (m.media_url ?? null),
    jaime: m.like_count ?? null, commentaires: m.comments_count ?? null,
    legende: m.caption ?? null, date: m.timestamp ?? null, lien: m.permalink ?? null,
  }));
  const interactions = medias.filter((m) => m.jaime != null).map((m) => (m.jaime ?? 0) + (m.commentaires ?? 0));
  const abonnes = c.followers_count ?? null;
  const engagement = abonnes && interactions.length
    ? Math.round((interactions.reduce((a, b) => a + b, 0) / interactions.length / abonnes) * 1000) / 10
    : null;
  return {
    username: c.username ?? null, abonnes, nb_posts: c.media_count ?? null, engagement,
    photo_profil: c.profile_picture_url ?? null, medias,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!META_TOKEN || !IG_USER_ID) return repondre(500, { erreur: "Secrets Meta manquants." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u, error: eU } = await admin.auth.getUser(jeton);
  if (eU || !u.user) return repondre(401, { erreur: "Connecte-toi d'abord." });

  const [{ data: c }, { data: um }] = await Promise.all([
    admin.from("creatrice").select("compte_instagram").eq("id", u.user.id).maybeSingle(),
    admin.from("univers_marque").select("comptes_reference").eq("creatrice_id", u.user.id).maybeSingle(),
  ]);
  const moi = nettoyer(c?.compte_instagram);

  // 1. Son compte : en direct si c'est le compte relié au jeton, sinon Business Discovery
  let compte = null;
  const relie = (await graph(IG_USER_ID, CHAMPS)) as CompteMeta | null;
  if (relie && (!moi || nettoyer(relie.username) === moi)) {
    compte = mettreEnForme(relie);
  } else if (moi) {
    const bd = await graph(IG_USER_ID, `business_discovery.username(${moi}){${CHAMPS}}`);
    const d = bd?.business_discovery as CompteMeta | undefined;
    if (d) compte = mettreEnForme(d);
  }

  // 2. Ses comptes de référence (4 au plus) : photo et abonnés, pour l'aperçu de la niche
  const refs = ((um?.comptes_reference ?? []) as string[]).slice(0, 4);
  const references = (await Promise.all(refs.map(async (r) => {
    const bd = await graph(IG_USER_ID, `business_discovery.username(${r}){username,followers_count,profile_picture_url}`);
    const d = bd?.business_discovery as CompteMeta | undefined;
    return d ? { username: d.username ?? r, abonnes: d.followers_count ?? null, photo_profil: d.profile_picture_url ?? null } : null;
  }))).filter(Boolean);

  return repondre(200, { compte, references });
});
