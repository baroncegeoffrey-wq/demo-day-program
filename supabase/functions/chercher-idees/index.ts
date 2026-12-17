// Program : fonction Supabase « chercher-idees »
// Trouve les idées de la semaine d'une créatrice dans les comptes de référence de sa niche.
//
// Appel : POST /functions/v1/chercher-idees   corps : { "creatrice_id": "<uuid>", "essai": false }
//   - depuis Make (chaque lundi), avec la clé secrète du serveur : creatrice_id obligatoire
//   - depuis l'app, avec le jeton de la créatrice connectée : elle ne peut viser qu'elle-même
//   - "essai": true  -> ne crée rien, renvoie seulement ce qui serait proposé
//
// Étapes :
//   1. lit univers_marque.comptes_reference et le rythme de publication
//   2. pour chaque compte : Business Discovery lit ses derniers posts (vues, j'aime, commentaires)
//   3. garde les posts qui marchent mieux que d'habitude (voir _shared/idees.ts)
//   4. Gemini trie : garde ce qu'une petite marque peut refaire avec un téléphone, et réécrit chaque titre
//      en concept clair (« Hot or not : 2 tenues, ta communauté vote »). Sans Gemini, on saute cette étape.
//   5. crée les idées (statut proposee). Une idée déjà proposée et pas encore swipée reçoit le nouveau titre.
//
// Secrets : META_ACCESS_TOKEN, INSTAGRAM_USER_ID (obligatoires), META_GRAPH_VERSION, GEMINI_API_KEY (facultatifs)

import { createClient } from "npm:@supabase/supabase-js@2";
import { appliquerTri, choisirIdees, limiterParCompte, nbVerdicts, construirePromptTri, lundiDe, nbIdees, SCHEMA_TRI, type CandidatTri, type CompteBD, type IdeeCandidate } from "../_shared/idees.ts";
import { appelerGemini, GEMINI_API_KEY } from "../_shared/gemini.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const META_TOKEN = Deno.env.get("META_ACCESS_TOKEN") ?? "";
const IG_USER_ID = Deno.env.get("INSTAGRAM_USER_ID") ?? "";
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") ?? "v25.0";

// Les clés « serveur » acceptées : l'ancienne service_role et les nouvelles clés secrètes de Supabase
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

function repondre(statut: number, corps: unknown) {
  return new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });
}

// Lit les derniers posts d'un compte pro. Si Meta refuse view_count, on réessaie sans.
async function lireCompte(nom: string): Promise<CompteBD> {
  const essayer = async (champs: string) => {
    const bd = `business_discovery.username(${nom}){username,media.limit(40){permalink,caption,media_type,media_product_type,media_url,like_count,comments_count,${champs}timestamp}}`;
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${IG_USER_ID}?fields=${encodeURIComponent(bd)}`;
    return await fetch(url, { headers: { Authorization: `Bearer ${META_TOKEN}` }, signal: AbortSignal.timeout(20_000) });
  };
  let r = await essayer("view_count,");
  if (r.status === 400) {
    const detail = await r.text();
    if (/view_count/i.test(detail)) r = await essayer("");
    else throw new Error(messageMeta(detail));
  }
  if (!r.ok) throw new Error(messageMeta(await r.text()));
  const j = await r.json();
  const bd = j?.business_discovery;
  if (!bd) throw new Error("réponse vide");
  return { username: bd.username ?? nom, media: bd.media?.data ?? [] };
}

// Lit le JSON renvoyé par Gemini (parfois entouré de ```json ... ```)
function lireJson(brut: string): unknown {
  const t = brut.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); }
}

function messageMeta(texte: string): string {
  try {
    const e = JSON.parse(texte)?.error;
    if (e?.code === 190) return "le token Meta a expiré ou n'est pas valide";
    if (e?.error_subcode === 2207013 || /not.*business|cannot be found/i.test(e?.error_user_msg ?? e?.message ?? "")) {
      return "compte introuvable ou pas un compte pro (Business Discovery ne lit que les comptes pro)";
    }
    return e?.error_user_msg || e?.message || texte.slice(0, 200);
  } catch {
    return texte.slice(0, 200);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return repondre(405, { erreur: "Utilise POST." });
  if (!META_TOKEN || !IG_USER_ID) return repondre(500, { erreur: "Les secrets META_ACCESS_TOKEN et INSTAGRAM_USER_ID doivent être définis." });

  let corps: { creatrice_id?: string; essai?: boolean };
  try { corps = await req.json(); } catch { corps = {}; }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

  // Qui appelle ?
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let creatriceId = corps.creatrice_id;
  if (!clesServeur().includes(jeton)) {
    const { data, error } = await admin.auth.getUser(jeton);
    if (error || !data.user) return repondre(401, { erreur: "Connecte-toi pour chercher des idées." });
    if (creatriceId && creatriceId !== data.user.id) return repondre(403, { erreur: "Tu ne peux chercher que tes propres idées." });
    creatriceId = data.user.id;
  }
  if (!creatriceId) return repondre(400, { erreur: "creatrice_id manquant." });

  try {
    const [{ data: univers }, { data: creatrice }] = await Promise.all([
      admin.from("univers_marque").select("comptes_reference, niche").eq("creatrice_id", creatriceId).maybeSingle(),
      admin.from("creatrice").select("posts_par_semaine, nom_marque, activite, cible, ton").eq("id", creatriceId).maybeSingle(),
    ]);
    const noms: string[] = [...new Set(((univers?.comptes_reference ?? []) as string[]).map((n) => n.trim().replace(/^@/, "")).filter(Boolean))];
    if (!noms.length) return repondre(400, { erreur: "Aucun compte de référence : remplis univers_marque.comptes_reference." });

    // 2. Lire les comptes (en parallèle)
    const resultats = await Promise.allSettled(noms.map((n) => lireCompte(n)));
    const comptes: CompteBD[] = [];
    const erreurs: Record<string, string> = {};
    resultats.forEach((r, i) => {
      if (r.status === "fulfilled") comptes.push(r.value);
      else erreurs["@" + noms[i]] = r.reason instanceof Error ? r.reason.message : String(r.reason);
    });
    if (!comptes.length) return repondre(502, { erreur: "Aucun compte n'a pu être lu.", erreurs });

    // 3. Choisir (deux fois plus de candidats que nécessaire : Gemini va en écarter)
    const nb = nbIdees(creatrice?.posts_par_semaine);
    // Les posts qu'elle a déjà gardés ou écartés ne reviennent jamais : sinon les meilleurs places
    // reviennent aux mêmes posts à chaque recherche, l'enregistrement les ignore, et c'est « Rien de nouveau ».
    const { data: dejaVues } = await admin.from("idee").select("url_post").eq("creatrice_id", creatriceId).in("statut", ["gardee", "ecartee"]);
    const exclure = new Set((dejaVues ?? []).map((x) => x.url_post as string));
    const legendes = new Map(comptes.flatMap((c) => c.media.map((m) => [m.permalink ?? "", m.caption ?? ""] as const)));
    // D'abord les Reels ; s'il n'y en a pas assez dans la niche, on prend tous les formats
    // Gemini en écarte une partie : on lui en donne le double. Pas assez ? on élargit petit à petit.
    let choix = choisirIdees(comptes, { nb: nb * 2, exclure });
    if (choix.length < nb * 1.5) choix = choisirIdees(comptes, { nb: nb * 2, minRatio: 0.6, maxAgeJours: 240, exclure });
    if (choix.length < nb) choix = choisirIdees(comptes, { nb: nb * 2, minRatio: 0.6, maxAgeJours: 240, reelsSeulement: false, exclure });
    // Et quelques photos ou carrousels : une photo se fait en 5 minutes, et garde le rythme de la semaine
    const photos = choisirIdees(comptes, { nb: Math.ceil(nb / 2), minRatio: 0.8, maxParCompte: 3, maxAgeJours: 240, photosSeulement: true, exclure });
    choix = [...choix, ...photos.filter((p) => !choix.some((c) => c.url_post === p.url_post))];
    const candidats: CandidatTri[] = choix.map((c) => ({ ...c, legende: legendes.get(c.url_post) }));

    // 4. Le tri par Gemini : seules les idées qu'il valide sont proposées (moins d'idées plutôt que des mauvaises)
    let idees: IdeeCandidate[] = limiterParCompte(candidats).slice(0, nb).map(({ legende: _l, ...c }) => c);
    let tri = "sans";
    if (GEMINI_API_KEY && candidats.length) {
      try {
        const marque = {
          nom_marque: creatrice?.nom_marque ?? null, activite: creatrice?.activite ?? null, cible: creatrice?.cible ?? null,
          ton: creatrice?.ton ?? null, niche: univers?.niche ?? null,
        };
        const brut = await appelerGemini([{ text: construirePromptTri(candidats, marque) }], SCHEMA_TRI);
        const json = lireJson(brut);
        // Aucun verdict : le tri n'a pas eu lieu (réponse vide ou coupée), on ne propose rien de non trié
        if (!nbVerdicts(json)) throw new Error("réponse de Gemini sans verdict");
        idees = appliquerTri(candidats, json, nb);
        tri = "gemini";
      } catch (e) {
        tri = "echec : " + (e instanceof Error ? e.message : String(e));
        console.warn("chercher-idees : tri Gemini impossible", tri);
      }
    }
    const lus = comptes.map((c) => ({ compte: "@" + c.username, posts: c.media.length }));
    if (corps.essai) return repondre(200, { essai: true, tri, comptes_lus: lus, erreurs, idees });
    // Sans le tri de Gemini, les idées sont brutes (titres en anglais, posts pas faisables) : on garde les actuelles
    if (tri !== "gemini" && GEMINI_API_KEY) {
      return repondre(503, { erreur: "L'IA qui trie les idées n'est pas disponible pour le moment (quota ou surcharge chez Google). Tes idées actuelles sont gardées : réessaie dans quelques minutes.", tri });
    }

    // 4. Enregistrer (une idée déjà proposée n'est pas recréée)
    const semaine = lundiDe(new Date());
    const lignes = idees.map((i) => ({
      url_post: i.url_post, compte_source: i.compte_source, format: i.format, nb_jaime: i.nb_jaime, nb_vues: i.nb_vues,
      titre: i.titre, pourquoi_proposee: i.pourquoi_proposee, creatrice_id: creatriceId, semaine, date_scrape: new Date().toISOString(),
    }));
    const { data: crees, error } = await admin.from("idee")
      .upsert(lignes, { onConflict: "creatrice_id,url_post", ignoreDuplicates: true })
      .select("id, titre, compte_source, format");
    if (error) return repondre(500, { erreur: "Idées trouvées mais pas enregistrées : " + error.message, erreurs });

    // Les idées déjà proposées et pas encore swipées reçoivent le titre et la raison à jour
    let misesAJour = 0;
    for (const l of lignes) {
      if (crees?.some((c) => c.titre === l.titre)) continue;
      const { count } = await admin.from("idee").update({ titre: l.titre, pourquoi_proposee: l.pourquoi_proposee }, { count: "exact" })
        .eq("creatrice_id", creatriceId).eq("url_post", l.url_post).eq("statut", "proposee");
      misesAJour += count ?? 0;
    }

    // Les anciennes idées pas encore swipées qui ne sont plus dans la sélection sont écartées : la liste reste fraîche
    // (même si le tri n'en garde aucune : une idée rejetée par Gemini ne doit plus être proposée)
    const gardees = new Set(lignes.map((l) => l.url_post));
    const { data: anciennes } = await admin.from("idee").select("id, url_post").eq("creatrice_id", creatriceId).eq("statut", "proposee");
    const aEcarter = (anciennes ?? []).filter((a) => !gardees.has(a.url_post)).map((a) => a.id);
    if (aEcarter.length) await admin.from("idee").update({ statut: "ecartee" }).in("id", aEcarter);

    return repondre(200, { tri, comptes_lus: lus, erreurs, idees_ecartees: aEcarter.length, idees_creees: crees?.length ?? 0, idees_mises_a_jour: misesAJour, idees: crees });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("chercher-idees :", message);
    return repondre(500, { erreur: message });
  }
});
