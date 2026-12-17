// Program : fonction Supabase « analyser-compte » (« Trouve ma niche »)
//
// Appel depuis l'app, avec le jeton de la créatrice :
//   POST /functions/v1/analyser-compte   corps : { "instagram": "@atelierlea", "description": "facultatif" }
//   ou { "garder": ["compte1", "compte2"] } pour enregistrer la liste après que la créatrice en a retiré
//   ou { "etape": "lire", "instagram": "atelierlea" } pour « Connecter » : lit seulement le profil public
//      (photo, nom, abonnés), en 1 à 2 secondes, sans Gemini et sans rien enregistrer
//   ou { "etape": "stats", "instagram": "atelierlea" } pour ses chiffres : abonnés et ses 24 derniers posts
//      (vues, j'aime, commentaires, date, miniature). Si c'est le compte de notre clé, aussi les abonnés
//      gagnés sur 7 jours (insights). Rien n'est enregistré.
//
// Étapes :
//   1. Business Discovery lit son compte (bio, abonnés, légendes des derniers posts) s'il est pro
//   2. Gemini (avec la recherche Google) déduit sa niche et propose 15 comptes à suivre
//   3. chaque compte proposé est vérifié avec Business Discovery : on garde ceux qui existent et publient
//   4. on enregistre univers_marque (niche, comptes_reference...) et on complète son profil s'il est vide
//
// Secrets : META_ACCESS_TOKEN, INSTAGRAM_USER_ID, META_GRAPH_VERSION, GEMINI_API_KEY, GEMINI_MODEL(_SECOURS)

import { createClient } from "npm:@supabase/supabase-js@2";
import { choisirComptes, construirePromptNiche, nettoyerCompte, normaliserNiche, type AnalyseNiche, type ProfilInstagram } from "../_shared/niche.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
// Chaque modèle a son propre quota gratuit (20 appels par jour pour 3.6 Flash, 500 pour les Lite) : à sec, on passe au suivant.
const RELAIS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const MODELES = [...new Set([Deno.env.get("GEMINI_MODEL") ?? "", ...(Deno.env.get("GEMINI_MODEL_SECOURS") ?? "").split(",").map((m) => m.trim()), ...RELAIS].filter(Boolean))];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const repondre = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

// Business Discovery : le profil public d'un compte pro
async function lireCompte(nom: string, avecPosts: boolean): Promise<ProfilInstagram | null> {
  const champs = avecPosts
    ? `business_discovery.username(${nom}){username,name,biography,followers_count,media_count,media.limit(12){caption}}`
    : `business_discovery.username(${nom}){username,followers_count,media_count}`;
  try {
    const r = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}?fields=${encodeURIComponent(champs)}`, {
      headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return null;
    const bd = (await r.json())?.business_discovery;
    if (!bd) return null;
    return {
      username: String(bd.username ?? nom).toLowerCase(), nom: bd.name ?? null, bio: bd.biography ?? null,
      abonnes: bd.followers_count ?? null, nb_posts: bd.media_count ?? null,
      legendes: ((bd.media?.data ?? []) as { caption?: string }[]).map((m) => m.caption ?? "").filter(Boolean),
    };
  } catch {
    return null;
  }
}

// Le profil public seul (pour « Connecter ») : nom, photo, abonnés
async function lireProfil(nom: string) {
  const champs = `business_discovery.username(${nom}){username,name,profile_picture_url,followers_count,media_count}`;
  try {
    const r = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}?fields=${encodeURIComponent(champs)}`, {
      headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return null;
    const bd = (await r.json())?.business_discovery;
    if (!bd) return null;
    return {
      username: String(bd.username ?? nom).toLowerCase(), nom: (bd.name as string | undefined) ?? null,
      photo: (bd.profile_picture_url as string | undefined) ?? null,
      abonnes: (bd.followers_count as number | undefined) ?? null, nb_posts: (bd.media_count as number | undefined) ?? null,
    };
  } catch {
    return null;
  }
}

// Ses chiffres : abonnés et 24 derniers posts. Si Meta refuse view_count, on redemande sans (les vues sont alors absentes).
async function lireStats(nom: string) {
  const appeler = (avecVues: boolean) => {
    const champs = `business_discovery.username(${nom}){username,followers_count,media.limit(24){id,media_type,media_product_type,like_count,comments_count,${avecVues ? "view_count," : ""}timestamp,thumbnail_url,media_url,permalink,caption}}`;
    return fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}?fields=${encodeURIComponent(champs)}`, {
      headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(20_000),
    });
  };
  try {
    let r = await appeler(true);
    if (r.status === 400 && /view_count/i.test(await r.clone().text())) r = await appeler(false);
    if (!r.ok) return null;
    const bd = (await r.json())?.business_discovery;
    if (!bd) return null;
    type M = { id: string; media_type?: string; media_product_type?: string; like_count?: number; comments_count?: number; view_count?: number; timestamp?: string; thumbnail_url?: string; media_url?: string; permalink?: string; caption?: string };
    const posts = ((bd.media?.data ?? []) as M[]).map((m) => ({
      id: m.id,
      format: m.media_product_type === "REELS" || m.media_type === "VIDEO" ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carrousel" : "photo",
      jaime: m.like_count ?? null, commentaires: m.comments_count ?? null, vues: m.view_count ?? null,
      date: m.timestamp ?? null, image: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : m.media_url ?? null),
      lien: m.permalink ?? null, legende: (m.caption ?? "").slice(0, 160),
    }));
    const username = String(bd.username ?? nom).toLowerCase();
    return { username, abonnes: (bd.followers_count as number | undefined) ?? null, posts, gagnes_7j: await gagnes7Jours(username) };
  } catch {
    return null;
  }
}

// Abonnés gagnés sur 7 jours : Meta ne le donne que pour le compte de notre clé (et à partir de 100 abonnés)
async function gagnes7Jours(username: string): Promise<number | null> {
  try {
    const moi = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}?fields=username`, { headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(10_000) });
    if (!moi.ok || String((await moi.json())?.username ?? "").toLowerCase() !== username) return null;
    const jusqua = Math.floor(Date.now() / 1000), depuis = jusqua - 7 * 86_400;
    const r = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}/insights?metric=follower_count&period=day&since=${depuis}&until=${jusqua}`, {
      headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return null;
    const valeurs = ((await r.json())?.data?.[0]?.values ?? []) as { value?: number }[];
    return valeurs.length ? valeurs.reduce((s, v) => s + (v.value ?? 0), 0) : null;
  } catch {
    return null;
  }
}

// Gemini avec la recherche Google (pour proposer de vrais comptes) ; sans recherche si elle est refusée
async function demanderGemini(prompt: string): Promise<string> {
  // Dès qu'un modèle coince (saturé, muet, réponse inutilisable), on passe au suivant. Si tous coincent, un second tour.
  // Une fonction Supabase a 150 s : on garde une marge.
  const fin = Date.now() + 130_000;
  let derniere = "";
  for (const tour of [1, 2]) {
    if (tour === 2) await new Promise((ok) => setTimeout(ok, 3_000));
    for (const modele of MODELES) {
      // Avec la recherche Google d'abord ; si elle est refusée (quota à part), le même modèle sans elle
      for (const avecRecherche of [true, false]) {
        const reste = fin - Date.now();
        if (reste < 8_000) break;
        let passerAuSuivant = true;
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`, {
            method: "POST",
            headers: { "x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              ...(avecRecherche ? { tools: [{ google_search: {} }] } : { generationConfig: { responseMimeType: "application/json" } }),
            }),
            signal: AbortSignal.timeout(Math.min(avecRecherche ? 55_000 : 30_000, reste)),
          });
          if (r.ok) {
            const j = await r.json();
            const t = (j?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
            try { lireJson(t); return t; } catch { derniere = `${modele} : réponse sans JSON lisible`; }
          } else {
            derniere = `${modele} ${r.status} : ${(await r.text()).slice(0, 200)}`;
            passerAuSuivant = r.status >= 500;
          }
        } catch (e) {
          derniere = `${modele} : ${e instanceof Error ? e.message : e}`;
        }
        console.warn("analyser-compte, Gemini coince :", derniere);
        if (passerAuSuivant) break;
      }
    }
  }
  throw new Error("Gemini n'a pas pu analyser le compte (" + derniere + ")");
}

function lireJson(brut: string): unknown {
  const t = brut.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!META_TOKEN || !IG_USER_ID || !GEMINI_API_KEY) return repondre(500, { erreur: "Secrets Meta ou Gemini manquants." });

  let corps: { instagram?: string; description?: string; garder?: string[]; etape?: "analyse" | "verifier" | "lire" | "stats"; analyse?: unknown; profil?: ProfilInstagram | null };
  try { corps = await req.json(); } catch { corps = {}; }
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u, error: eU } = await admin.auth.getUser(jeton);
  if (eU || !u.user) return repondre(401, { erreur: "Connecte-toi d'abord." });
  const id = u.user.id;

  // Mode « lire » : le bouton « Connecter » de l'écran « On fait connaissance ? »
  // Exemple : { etape: "lire", instagram: "atelierlea" } → { compte: { username, nom, photo, abonnes, nb_posts } }
  if (corps.etape === "lire") {
    const nom = corps.instagram ? nettoyerCompte(corps.instagram) : null;
    if (!nom) return repondre(400, { erreur: "Tape le nom de ton compte Instagram." });
    const compte = await lireProfil(nom);
    // Meta répond pareil pour un compte qui n'existe pas, privé ou personnel : un seul message, côté app
    if (!compte) return repondre(404, { erreur: "introuvable" });
    return repondre(200, { compte });
  }

  // Mode « stats » : les chiffres de son compte, pour « Ta niche, décryptée » et l'accueil
  // Exemple : { etape: "stats", instagram: "atelierlea" } → { abonnes, posts: [...], gagnes_7j }
  if (corps.etape === "stats") {
    const nom = corps.instagram ? nettoyerCompte(corps.instagram) : null;
    if (!nom) return repondre(400, { erreur: "Tape le nom de ton compte Instagram." });
    const stats = await lireStats(nom);
    if (!stats) return repondre(404, { erreur: "introuvable" });
    return repondre(200, stats);
  }

  // Mode « garder » : la créatrice a retiré des comptes de la liste proposée
  if (Array.isArray(corps.garder)) {
    const garder = corps.garder.map((c) => nettoyerCompte(String(c))).filter((c): c is string => !!c).slice(0, 12);
    const { error } = await admin.from("univers_marque").update({ comptes_reference: garder }).eq("creatrice_id", id);
    return error ? repondre(500, { erreur: error.message }) : repondre(200, { comptes_reference: garder });
  }

  const moi = corps.instagram ? nettoyerCompte(corps.instagram) : null;
  const description = corps.description?.trim() || null;

  // En deux appels (chacun loin de la limite de 150 s d'une fonction) :
  //   etape "analyse"  : lecture du compte + Gemini → { profil, analyse } (sans rien enregistrer)
  //   etape "verifier" : vérification des comptes proposés + enregistrement
  // Sans etape : les deux à la suite.
  let profil: ProfilInstagram | null = null;
  let analyse: AnalyseNiche;
  if (corps.etape === "verifier") {
    analyse = normaliserNiche(corps.analyse);
    profil = corps.profil ?? null;
  } else {
    if (!moi && !description) return repondre(400, { erreur: "Donne ton @Instagram ou dis en une phrase ce que tu fais." });
    // 1. Son compte
    profil = moi ? await lireCompte(moi, true) : null;
    // 2. Gemini
    try {
      analyse = normaliserNiche(lireJson(await demanderGemini(construirePromptNiche(profil, description))));
    } catch (e) {
      return repondre(502, { erreur: e instanceof Error ? e.message : String(e) });
    }
    if (corps.etape === "analyse") return repondre(200, { profil, analyse });
  }

  // 3. Vérification des comptes proposés (en parallèle)
  const verifs = await Promise.all(analyse.candidats.map(async (c) => {
    const p = await lireCompte(c.compte, false);
    return p ? { compte: p.username, abonnes: p.abonnes ?? 0, nb_posts: p.nb_posts ?? 0, raison: c.raison } : null;
  }));
  // Seuil de taille : 1 000 abonnés ou 5 % des siens (voir choisirComptes)
  const comptes = choisirComptes(verifs.filter((v): v is NonNullable<typeof v> => v !== null), moi ?? profil?.username ?? null, profil?.abonnes ?? null);

  // 4. Enregistrement
  const { error: eU2 } = await admin.from("univers_marque").upsert({
    creatrice_id: id, niche: analyse.niche, territoire_marque: analyse.territoire_marque,
    bio: profil?.bio ?? null, nb_abonnes: profil?.abonnes ?? 0, comptes_reference: comptes.map((c) => c.compte),
    date_analyse: new Date().toISOString().slice(0, 10), source: "meta",
  }, { onConflict: "creatrice_id" });
  if (eU2) return repondre(500, { erreur: "Analyse faite mais pas enregistrée : " + eU2.message });

  const { data: cr } = await admin.from("creatrice").select("nom_marque, activite, cible, ton, compte_instagram").eq("id", id).maybeSingle();
  const maj: Record<string, string> = {};
  if (!cr?.nom_marque && analyse.nom_marque) maj.nom_marque = analyse.nom_marque;
  if (!cr?.activite && analyse.activite) maj.activite = analyse.activite;
  if (!cr?.cible && analyse.cible) maj.cible = analyse.cible;
  if (!cr?.ton && analyse.ton) maj.ton = analyse.ton;
  const pseudo = moi ?? profil?.username ?? null;
  if (!cr?.compte_instagram && pseudo) maj.compte_instagram = "@" + pseudo;
  if (Object.keys(maj).length) await admin.from("creatrice").update(maj).eq("id", id);

  return repondre(200, {
    compte_lu: !!profil, profil: profil ? { username: profil.username, abonnes: profil.abonnes, bio: profil.bio } : null,
    analyse: { ...analyse, candidats: undefined }, comptes, proposes: analyse.candidats.length,
  });
});
