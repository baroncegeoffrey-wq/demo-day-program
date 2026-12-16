// Relais d'images Instagram, pour lire leurs couleurs dans le navigateur.
//
// Pourquoi : la page Profil calcule la palette de la créatrice à partir de ses derniers posts
// (carte « Ton univers visuel »). Le navigateur ne peut pas lire les pixels d'une image d'un autre site
// (CORS) : on la fait passer par ici, sur notre domaine.
//
// Exemple : /api/image?u=https://scontent.cdninstagram.com/... renvoie l'image telle quelle.
// Seules les adresses des serveurs d'images Instagram sont acceptées (pas de relais ouvert).

export const runtime = "nodejs";

const HOTES = [/\.cdninstagram\.com$/, /\.fbcdn\.net$/];

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("u");
  let cible: URL;
  try { cible = new URL(u ?? ""); } catch { return new Response("Adresse invalide", { status: 400 }); }
  if (cible.protocol !== "https:" || !HOTES.some((h) => h.test(cible.hostname))) {
    return new Response("Adresse refusée", { status: 400 });
  }
  const r = await fetch(cible, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const type = r?.headers.get("content-type") ?? "";
  if (!r || !r.ok || !type.startsWith("image/")) return new Response("Image introuvable", { status: 502 });
  return new Response(r.body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" } });
}
