// Program : fonction Supabase « generer-aides »
// Écrit le storyboard (idée vidéo) ou la composition (idée photo) d'une idée gardée, avec Gemini.
//
// Appel : POST /functions/v1/generer-aides   corps : { "idee_id": "<uuid>", "forcer": false }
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
//   META_ACCESS_TOKEN, INSTAGRAM_USER_ID, META_GRAPH_VERSION (facultatifs : sans eux, Gemini travaille sans le média source)

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  construirePrompt, estVideo, lireJson, nomCompte, normaliserComposition, normaliserStoryboard,
  ReponseInvalide, SCHEMA_COMPOSITION, SCHEMA_STORYBOARD, trouverMedia, type Contexte, type MediaSource,
} from "../_shared/aides.ts";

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
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.6-flash";
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";

const TAILLE_MAX_VIDEO = 18 * 1024 * 1024; // au-delà, on n'envoie que la miniature (envoi direct limité à ~20 Mo)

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

async function telecharger(url: string, max: number): Promise<{ data: string; mime: string } | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const taille = Number(r.headers.get("content-length") ?? "0");
    if (taille > max) return null;
    const octets = new Uint8Array(await r.arrayBuffer());
    if (octets.byteLength > max) return null;
    const mime = (r.headers.get("content-type") ?? "").split(";")[0] || "application/octet-stream";
    return { data: encodeBase64(octets), mime };
  } catch {
    return null;
  }
}

// ---------- Appel à Gemini ----------

async function appelerGemini(parts: unknown[], schema: unknown): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const envoyer = (config: Record<string, unknown>, morceaux: unknown[]) =>
    fetch(url, {
      method: "POST",
      headers: { "x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: morceaux }], generationConfig: config }),
    });

  // 1er essai : JSON imposé par le schéma
  let r = await envoyer({ responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0.7 }, parts);

  // Si l'API refuse le schéma (format qui change selon les versions), on le met dans le texte
  if (r.status === 400) {
    const detail = await r.text();
    console.warn("Gemini refuse le schéma, nouvel essai sans :", detail.slice(0, 300));
    const avecSchema = [...parts, { text: "Réponds UNIQUEMENT avec un objet JSON qui respecte ce schéma :\n" + JSON.stringify(schema) }];
    r = await envoyer({ responseMimeType: "application/json", temperature: 0.7 }, avecSchema);
  }
  if (!r.ok) throw new Error(`Gemini a répondu ${r.status} : ${(await r.text()).slice(0, 300)}`);

  const j = await r.json();
  const texte = (j?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  if (!texte) throw new ReponseInvalide("Gemini n'a renvoyé aucun texte (contenu bloqué ou réponse vide).");
  return texte;
}

// ---------- La fonction ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!GEMINI_API_KEY) return repondre(500, { erreur: "Le secret GEMINI_API_KEY n'est pas défini." });

  let corps: { idee_id?: string; forcer?: boolean };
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
    if (vid) { parts.push({ inline_data: { mime_type: vid.mime.startsWith("video/") ? vid.mime : "video/mp4", data: vid.data } }); aLaVideo = true; }
  }
  if (source && !aLaVideo) {
    const urlImage = video ? source.thumbnail_url : (source.media_url ?? source.thumbnail_url);
    const img = urlImage ? await telecharger(urlImage, 8 * 1024 * 1024) : null;
    if (img && img.mime.startsWith("image/")) { parts.push({ inline_data: { mime_type: img.mime, data: img.data } }); aLImage = true; }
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
  parts.push({ text: construirePrompt(contexte) });

  // 3 et 4. Gemini, vérification, enregistrement
  try {
    const brut = await appelerGemini(parts, video ? SCHEMA_STORYBOARD : SCHEMA_COMPOSITION);
    const aide = video ? normaliserStoryboard(lireJson(brut), aLaVideo) : normaliserComposition(lireJson(brut));
    const { error: eMaj } = await admin.from("idee").update({ [colonne]: JSON.stringify(aide) }).eq("id", idee.id);
    if (eMaj) return repondre(500, { erreur: "Aide générée mais pas enregistrée : " + eMaj.message });
    return repondre(200, { type: aide.type, aide, media_source: aLaVideo ? "video" : aLImage ? "image" : "aucun" });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("generer-aides :", message);
    return repondre(e instanceof ReponseInvalide ? 502 : 500, { erreur: message });
  }
});

function lireJsonOuTexte(x: string): unknown {
  try { return JSON.parse(x); } catch { return x; }
}
