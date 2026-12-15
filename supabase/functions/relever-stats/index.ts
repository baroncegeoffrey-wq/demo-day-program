// Program : fonction Supabase « relever-stats »
// Lit sur Instagram les vues, j'aime et commentaires des posts publiés et les range dans la table statistique
// (une ligne par post et par jour : relancer le même jour met la ligne à jour).
//
// Appel : POST /functions/v1/relever-stats   corps : {} ou { "post_id": "<uuid>" }
//   - avec la clé service_role (Make, une fois par jour) : tous les posts publiés
//   - avec le jeton d'une créatrice (bouton « Mettre à jour » de l'écran Stats) : seulement ses posts
//
// Comment on retrouve le post sur Instagram : publier-posts garde son lien (post.instagram_url).
// On lit les derniers médias du compte (/{INSTAGRAM_USER_ID}/media) et on compare le code du lien
// (https://www.instagram.com/reel/ABC123/ → ABC123).
//
// Secrets : META_ACCESS_TOKEN, INSTAGRAM_USER_ID, META_GRAPH_VERSION (les mêmes que publier-posts).
// Les vues demandent la permission instagram_manage_insights : sans elle, on range quand même
// les j'aime et les commentaires, et la réponse le signale.

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const repondre = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

// Même règle que publier-posts : la clé du serveur, ou une clé service_role valide collée dans Make
function clesServeur(): string[] {
  const cles = [SERVICE_ROLE];
  try {
    const nouvelles = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    for (const v of Object.values(nouvelles)) if (typeof v === "string") cles.push(v);
  } catch { /* pas de nouvelles clés */ }
  return cles.filter(Boolean);
}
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

async function meta(chemin: string, params: Record<string, string>) {
  const url = new URL(`${GRAPH}/${chemin}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, { headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? `Instagram a répondu ${r.status}`);
  return j;
}

// https://www.instagram.com/reel/ABC123/?igsh=x → ABC123
export function codeLien(lien: string | null | undefined): string | null {
  if (!lien) return null;
  const m = lien.match(/instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([^/?#]+)/i);
  return m ? m[1] : null;
}

interface MediaIG { id: string; permalink?: string; like_count?: number; comments_count?: number }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!META_TOKEN || !IG_USER_ID) return repondre(500, { erreur: "Les secrets META_ACCESS_TOKEN et INSTAGRAM_USER_ID doivent être définis." });

  let corps: { post_id?: string };
  try { corps = await req.json(); } catch { corps = {}; }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let requete = admin.from("post").select("id, instagram_url").eq("statut", "publie").not("instagram_url", "is", null);
  if (!(await estCleServeur(jeton))) {
    const { data, error } = await admin.auth.getUser(jeton);
    if (error || !data.user) return repondre(401, { erreur: "Connecte-toi pour mettre à jour tes chiffres." });
    requete = requete.eq("creatrice_id", data.user.id);
  }
  if (corps.post_id) requete = requete.eq("id", corps.post_id);

  const { data: posts, error } = await requete;
  if (error) return repondre(500, { erreur: error.message });
  if (!posts?.length) return repondre(200, { releves: [], message: "Aucun post publié à relever." });

  // Les 100 derniers médias du compte, rangés par code de lien
  let medias: MediaIG[];
  try {
    const j = await meta(`${IG_USER_ID}/media`, { fields: "id,permalink,like_count,comments_count", limit: "100" });
    medias = (j.data ?? []) as MediaIG[];
  } catch (e) {
    return repondre(502, { erreur: "Instagram ne répond pas : " + (e instanceof Error ? e.message : String(e)) });
  }
  const parCode = new Map(medias.map((m) => [codeLien(m.permalink), m]));

  const aujourdhui = new Date().toISOString().slice(0, 10);
  const releves: Record<string, unknown>[] = [];
  let sansVues = false;

  for (const post of posts) {
    const media = parCode.get(codeLien(post.instagram_url));
    if (!media) { releves.push({ post_id: post.id, ok: false, raison: "Post introuvable parmi les 100 derniers du compte." }); continue; }

    let vues: number | null = null;
    try {
      const ins = await meta(`${media.id}/insights`, { metric: "views" });
      vues = Number(ins.data?.[0]?.values?.[0]?.value ?? ins.data?.[0]?.total_value?.value ?? 0);
    } catch {
      sansVues = true; // permission instagram_manage_insights absente, ou post trop récent
    }

    // Sans vues lues, on ne touche pas aux vues déjà rangées ce jour-là
    const ligne = { post_id: post.id, date_releve: aujourdhui, ...(vues === null ? {} : { vues }), jaime: media.like_count ?? 0, commentaires: media.comments_count ?? 0 };
    const { error: e } = await admin.from("statistique").upsert(ligne, { onConflict: "post_id,date_releve" });
    releves.push(e ? { post_id: post.id, ok: false, raison: e.message } : { ...ligne, ok: true });
  }

  return repondre(200, {
    releves,
    ...(sansVues ? { attention: "Vues non lues : le jeton Meta doit avoir la permission instagram_manage_insights." } : {}),
  });
});
