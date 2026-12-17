// Program : fonction Supabase « generer-aides »
// Écrit le storyboard (idée vidéo) ou la composition (idée photo) d'une idée gardée, avec Gemini.
//
// Appel : POST /functions/v1/generer-aides   corps : { "idee_id": "<uuid>", "forcer": false }
// "essai": true (avec "forcer") : rend le résultat sans l'enregistrer, pour tester
// Réécrire une légende : corps : { "idee_id": "<uuid>", "action": "legende", "consigne": "plus_court", "legende": "..." }
//   -> { legende, hashtags } (rien n'est enregistré : l'app enregistre quand Léa programme)
//   - depuis l'app, avec le jeton de la créatrice connectée (elle ne peut viser que ses idées)
//   - depuis Make, avec la clé service_role
//
// Étapes :
//   1. lit l'idée, la marque et l'univers de marque
//   2. retrouve le post source via Business Discovery (vidéo si dispo, sinon miniature, plus la légende)
//   3. envoie tout à Gemini, qui répond en JSON
//   4. vérifie et nettoie la réponse, l'enregistre dans idee.storyboard ou idee.composition_image
//
// Secrets à définir dans Supabase (Edge Functions > Secrets) :
//   GEMINI_API_KEY (obligatoire), GEMINI_MODEL (facultatif),
//   GEMINI_MODEL_SECOURS (facultatif : un ou plusieurs modèles, séparés par des virgules, essayés si le premier est saturé),
//   META_ACCESS_TOKEN, INSTAGRAM_USER_ID, META_GRAPH_VERSION (facultatifs : sans eux, Gemini travaille sans le média source)

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  appliquerDecoupage, construirePrompt, decoupageImposable, estVideo, normaliserDecoupage, PROMPT_DECOUPAGE, SCHEMA_DECOUPAGE, type Prise, lireJson, nomCompte, normaliserComposition, normaliserStoryboard,
  ReponseInvalide, SCHEMA_COMPOSITION, SCHEMA_STORYBOARD, trouverMedia, type Contexte, type MediaSource,
  CONSIGNES_LEGENDE, construirePromptLegende, normaliserLegende, SCHEMA_LEGENDE, type ConsigneLegende,
} from "../_shared/aides.ts";
import { appelerGemini, deposerFichier, GEMINI_API_KEY, GeminiSature, GeminiVide } from "../_shared/gemini.ts";
import { construirePromptRetouche, normaliserReglages, normaliserRetouche, SCHEMA_RETOUCHE, type PlanPourRetouche } from "../_shared/montage.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Les clés « serveur » acceptées : l'ancienne service_role et les nouvelles clés secrètes de Supabase
function clesServeur(): string[] {
  const cles = [SERVICE_ROLE];
  try {
    const nouvelles = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    for (const v of Object.values(nouvelles)) if (typeof v === "string") cles.push(v);
  } catch { /* pas de nouvelles clés */ }
  return cles.filter(Boolean);
}
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";

const TAILLE_MAX_VIDEO = 40 * 1024 * 1024; // au-delà, on n'envoie que la miniature
// Une fonction Supabase doit répondre en 150 s : on s'arrête avant, avec un message clair
const TEMPS_TOTAL_MS = 140_000;

// Par défaut, Gemini ne regarde qu'une image par seconde : il rate les zooms de montage, qui durent souvent moins d'une seconde
const IMAGES_PAR_SECONDE = 5;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function repondre(statut: number, corps: unknown) {
  return new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });
}

// ---------- Business Discovery : retrouver le post source ----------

async function chercherSource(compteSource: string, urlPost: string): Promise<MediaSource | null> {
  if (!META_TOKEN || !IG_USER_ID) return null;
  const nom = nomCompte(compteSource);
  if (!nom) return null;
  const champs = `business_discovery.username(${nom}){media.limit(50){permalink,media_url,thumbnail_url,media_type,caption}}`;
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}?fields=${encodeURIComponent(champs)}`;
  try {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${META_TOKEN}` } });
    if (!r.ok) {
      console.warn("Business Discovery a répondu", r.status, (await r.text()).slice(0, 300));
      return null;
    }
    const j = await r.json();
    return trouverMedia(j?.business_discovery?.media?.data ?? [], urlPost);
  } catch (e) {
    console.warn("Business Discovery injoignable :", e);
    return null;
  }
}

function encodeBase64(octets: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < octets.length; i += 0x8000) bin += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function telecharger(url: string, max: number): Promise<{ octets: Uint8Array<ArrayBuffer>; mime: string } | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const taille = Number(r.headers.get("content-length") ?? "0");
    if (taille > max) { await r.body?.cancel(); return null; }
    const octets = new Uint8Array(await r.arrayBuffer());
    if (octets.byteLength > max) return null;
    const mime = (r.headers.get("content-type") ?? "").split(";")[0] || "application/octet-stream";
    return { octets, mime };
  } catch {
    return null;
  }
}

// ---------- Appel à Gemini ----------

// ---------- La fonction ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!GEMINI_API_KEY) return repondre(500, { erreur: "Le secret GEMINI_API_KEY n'est pas défini." });

  let corps: { idee_id?: string; forcer?: boolean; essai?: boolean; action?: string; consigne?: string; legende?: string; reglages?: unknown; plans?: PlanPourRetouche[]; musique?: string | null };
  try { corps = await req.json(); } catch { return repondre(400, { erreur: "Corps JSON attendu : { idee_id }." }); }
  if (!corps.idee_id) return repondre(400, { erreur: "idee_id manquant." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

  // Qui appelle ?
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let creatriceAppelante: string | null = null;
  if (!clesServeur().includes(jeton)) {
    const { data, error } = await admin.auth.getUser(jeton);
    if (error || !data?.user) return repondre(401, { erreur: "Connecte-toi pour générer les aides." });
    creatriceAppelante = data.user.id;
  }

  // 1. L'idée, la marque, l'univers
  const { data: idee, error: eIdee } = await admin.from("idee").select("*").eq("id", corps.idee_id).maybeSingle();
  if (eIdee || !idee) return repondre(404, { erreur: "Idée introuvable." });
  if (creatriceAppelante && idee.creatrice_id !== creatriceAppelante) return repondre(404, { erreur: "Idée introuvable." });

  // Mode « réécrire la légende » : rapide, sans média, rien d'enregistré
  if (corps.action === "legende") {
    const consigne = (corps.consigne && corps.consigne in CONSIGNES_LEGENDE ? corps.consigne : "plus_court") as ConsigneLegende;
    const { data: cr } = await admin.from("creatrice").select("nom_marque, activite, cible, ton").eq("id", idee.creatrice_id).maybeSingle();
    const marque = { nom_marque: cr?.nom_marque ?? null, activite: cr?.activite ?? null, cible: cr?.cible ?? null, ton: cr?.ton ?? null, niche: null, territoire_marque: null };
    try {
      const brut = await appelerGemini([{ text: construirePromptLegende(marque, idee.titre, String(corps.legende ?? ""), consigne) }], SCHEMA_LEGENDE, { rapide: true, budgetMs: 40_000 });
      return repondre(200, normaliserLegende(lireJson(brut)));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (e instanceof GeminiSature) return repondre(503, { erreur: "Gemini est saturé en ce moment. Réessaie dans une minute.", detail: message });
      return repondre(502, { erreur: message });
    }
  }

  // Mode « retouche » : la créatrice dit ce qu'elle veut changer dans le montage, Gemini rend les nouveaux réglages
  if (corps.action === "retouche") {
    const consigne = String(corps.consigne ?? "").trim();
    if (!consigne) return repondre(400, { erreur: "Dis ce que tu veux changer." });
    const plans = (Array.isArray(corps.plans) ? corps.plans : []).slice(0, 8);
    try {
      const brut = await appelerGemini([{ text: construirePromptRetouche(consigne, normaliserReglages(corps.reglages), plans, corps.musique ?? null) }], SCHEMA_RETOUCHE, { rapide: true, budgetMs: 40_000 });
      return repondre(200, normaliserRetouche(lireJson(brut)));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (e instanceof GeminiSature) return repondre(503, { erreur: "Gemini est saturé en ce moment. Réessaie dans une minute.", detail: message });
      return repondre(502, { erreur: message });
    }
  }

  // Mode « source » : le lien de la vidéo d'origine (lien Instagram temporaire, relu à chaque fois, rien n'est copié)
  // pour montrer chaque plan de l'original en boucle dans le storyboard
  if (corps.action === "source") {
    const s = await chercherSource(idee.compte_source, idee.url_post);
    return repondre(200, { video: s?.media_url && /VIDEO|REELS/i.test(s.media_type ?? "") ? s.media_url : null, image: s?.thumbnail_url ?? s?.media_url ?? null });
  }

  const debut = Date.now();
  if (idee.statut !== "gardee" && !corps.forcer) return repondre(409, { erreur: "Garde l'idée avant de générer ses aides." });

  const video = estVideo(idee.format);
  const colonne = video ? "storyboard" : "composition_image";
  if (idee[colonne] && !corps.forcer) {
    return repondre(200, { type: video ? "video" : "photo", aide: lireJsonOuTexte(idee[colonne]), deja_genere: true });
  }

  const [{ data: creatrice }, { data: univers }] = await Promise.all([
    admin.from("creatrice").select("nom_marque, activite, cible, ton").eq("id", idee.creatrice_id).maybeSingle(),
    admin.from("univers_marque").select("niche, territoire_marque").eq("creatrice_id", idee.creatrice_id).maybeSingle(),
  ]);

  // 2. Le post source
  const source = await chercherSource(idee.compte_source, idee.url_post);
  const parts: unknown[] = [];
  let aLaVideo = false, aLImage = false;
  if (source && video && source.media_url) {
    const vid = await telecharger(source.media_url, TAILLE_MAX_VIDEO);
    const mime = vid?.mime.startsWith("video/") ? vid.mime : "video/mp4";
    const uri = vid ? await deposerFichier(vid.octets, mime) : null;
    if (uri) { parts.push({ file_data: { mime_type: mime, file_uri: uri }, video_metadata: { fps: IMAGES_PAR_SECONDE } }); aLaVideo = true; }
  }
  if (source && !aLaVideo) {
    const urlImage = video ? source.thumbnail_url : (source.media_url ?? source.thumbnail_url);
    const img = urlImage ? await telecharger(urlImage, 8 * 1024 * 1024) : null;
    if (img && img.mime.startsWith("image/")) { parts.push({ inline_data: { mime_type: img.mime, data: encodeBase64(img.octets) } }); aLImage = true; }
  }

  const contexte: Contexte = {
    idee: {
      titre: idee.titre, format: idee.format, ambiance: idee.ambiance, pourquoi_proposee: idee.pourquoi_proposee,
      compte_source: idee.compte_source, nb_vues: idee.nb_vues, nb_jaime: idee.nb_jaime,
    },
    marque: {
      nom_marque: creatrice?.nom_marque ?? null, activite: creatrice?.activite ?? null, cible: creatrice?.cible ?? null,
      ton: creatrice?.ton ?? null, niche: univers?.niche ?? null, territoire_marque: univers?.territoire_marque ?? null,
    },
    source: { legende: source?.caption ?? null, a_la_video: aLaVideo, a_l_image: aLImage },
  };

  // 3a. Observer le montage de l'original (prises et effets). Si ça échoue, on continue sans.
  let prises: Prise[] | null = null;
  if (aLaVideo) {
    try {
      const vu = normaliserDecoupage(lireJson(await appelerGemini([...parts, { text: PROMPT_DECOUPAGE }], SCHEMA_DECOUPAGE, { temperature: 0, budgetMs: 55_000 })));
      if (decoupageImposable(vu)) prises = vu;
    } catch (e) { console.warn("Découpage non mesuré :", e instanceof Error ? e.message : e); }
    // Le découpage est connu : pour écrire l'idée, une image par seconde suffit (plus rapide, moins de quota)
    if (prises) parts[0] = { file_data: (parts[0] as { file_data: unknown }).file_data };
  }
  parts.push({ text: construirePrompt(contexte, prises) });

  // 3b et 4. Gemini écrit l'idée, vérification, enregistrement
  try {
    const brut = await appelerGemini(parts, video ? SCHEMA_STORYBOARD : SCHEMA_COMPOSITION, { budgetMs: Math.min(aLaVideo ? 80_000 : 115_000, TEMPS_TOTAL_MS - (Date.now() - debut)) });
    const storyboard = video ? normaliserStoryboard(lireJson(brut), aLaVideo) : null;
    const aide = storyboard ? (prises ? appliquerDecoupage(storyboard, prises) : storyboard) : normaliserComposition(lireJson(brut));
    // Essai : on montre le résultat sans toucher à ce qui est enregistré
    if (corps.essai) return repondre(200, { essai: true, type: aide.type, aide, media_source: aLaVideo ? "video" : aLImage ? "image" : "aucun", decoupage: !!prises, secondes: Math.round((Date.now() - debut) / 1000) });
    const { error: eMaj } = await admin.from("idee").update({ [colonne]: JSON.stringify(aide) }).eq("id", idee.id);
    if (eMaj) return repondre(500, { erreur: "Aide générée mais pas enregistrée : " + eMaj.message });
    return repondre(200, { type: aide.type, aide, media_source: aLaVideo ? "video" : aLImage ? "image" : "aucun" });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("generer-aides :", message);
    if (e instanceof GeminiSature) {
      return repondre(503, { erreur: "Gemini est saturé en ce moment. Réessaie dans une minute.", detail: message });
    }
    return repondre(e instanceof ReponseInvalide || e instanceof GeminiVide ? 502 : 500, { erreur: message });
  }
});

function lireJsonOuTexte(x: string): unknown {
  try { return JSON.parse(x); } catch { return x; }
}
