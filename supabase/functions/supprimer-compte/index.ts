// Program : fonction Supabase « supprimer-compte » (bouton « Supprimer mon compte » du Profil)
//
// Appel depuis l'app, avec le jeton de la créatrice :
//   POST /functions/v1/supprimer-compte   corps : { "confirmer": true }
//
// Ce qu'elle fait, pour la créatrice connectée seulement :
//   1. supprime ses fichiers du bucket « medias » (son dossier medias/<son id>/...)
//   2. supprime son compte (auth.users). La base suit toute seule : creatrice est liée au compte
//      « on delete cascade », et univers_marque, idee, post, media, rappel, statistique suivent creatrice.
//
// Exemple avec Léa : elle touche « Supprimer mon compte », confirme, et tout ce qu'elle a mis dans l'app
// disparaît (profil, idées, posts, photos et vidéos). Ses posts déjà publiés restent sur Instagram.
//
// La clé service_role reste ici, côté serveur : le front ne peut pas supprimer un compte lui-même.

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

  let corps: { confirmer?: boolean };
  try { corps = await req.json(); } catch { corps = {}; }
  if (corps.confirmer !== true) return repondre(400, { erreur: "Confirme la suppression." });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u, error: eU } = await admin.auth.getUser(jeton);
  if (eU || !u.user) return repondre(401, { erreur: "Connecte-toi d'abord." });
  const id = u.user.id;

  // 1. Ses fichiers : medias/<id>/<post>/<fichier>
  const bucket = admin.storage.from("medias");
  const { data: dossiers } = await bucket.list(id, { limit: 1000 });
  const chemins: string[] = [];
  for (const d of dossiers ?? []) {
    if (d.id) { chemins.push(`${id}/${d.name}`); continue; } // fichier posé directement dans son dossier
    const { data: fichiers } = await bucket.list(`${id}/${d.name}`, { limit: 1000 });
    for (const f of fichiers ?? []) chemins.push(`${id}/${d.name}/${f.name}`);
  }
  for (let i = 0; i < chemins.length; i += 100) await bucket.remove(chemins.slice(i, i + 100));

  // 2. Son compte (et, par cascade, toutes ses lignes en base)
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return repondre(500, { erreur: "La suppression n'a pas marché : " + error.message });
  return repondre(200, { supprime: true, fichiers: chemins.length });
});
