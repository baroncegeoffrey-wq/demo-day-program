// Côté app : lire une aide déjà enregistrée, ou demander à la fonction Supabase de la générer.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Composition, Storyboard } from "../../supabase/functions/_shared/aides";
import { corrigerAide } from "../../supabase/functions/_shared/francais";

// Branche dev/refonte : on appelle la copie « -dev » de la fonction, pour ne pas toucher à celle en ligne.
// À la fusion dans main : redéployer generer-aides avec ce code, puis remettre "generer-aides" ici.
export const FONCTION_AIDES: string = "generer-aides-dev";
// Idem pour la recherche d'idées (copie « -dev » avec le tri par Gemini). À la fusion : remettre "chercher-idees".
export const FONCTION_IDEES: string = "chercher-idees-dev";

export type Aide = Storyboard | Composition;

// Lit storyboard / composition_image d'une idée (null si pas encore généré ou ancien format texte)
export function lireAide(idee: { storyboard: string | null; composition_image: string | null }): Aide | null {
  const brut = idee.storyboard ?? idee.composition_image;
  if (!brut) return null;
  try {
    const a = JSON.parse(brut);
    return a && (a.type === "video" || a.type === "photo") ? corrigerAide(a as Aide) : null;
  } catch {
    return null;
  }
}

// Demande à Gemini (via la fonction Supabase) de générer l'aide d'une idée gardée.
// Compter 10 à 40 secondes : afficher un écran d'attente.
export async function genererAide(supabase: SupabaseClient, ideeId: string, forcer = false): Promise<Aide> {
  let { data, error } = await supabase.functions.invoke(FONCTION_AIDES, { body: { idee_id: ideeId, forcer } });
  // Si la copie -dev n'est pas (encore) déployée, on se rabat sur la fonction en ligne
  const statut = (error as { context?: unknown } | null)?.context instanceof Response ? ((error as { context: Response }).context.status) : 0;
  if (error && statut === 404 && FONCTION_AIDES !== "generer-aides") {
    ({ data, error } = await supabase.functions.invoke("generer-aides", { body: { idee_id: ideeId, forcer } }));
  }
  if (error) {
    // La fonction renvoie { erreur } en JSON : on affiche ce message plutôt que « non-2xx status code »
    const reponse = (error as { context?: unknown }).context;
    if (reponse instanceof Response) {
      const corps = await reponse.json().catch(() => null);
      if (corps?.erreur) throw new Error(corps.erreur);
    }
    throw new Error(error.message);
  }
  if (data?.erreur) throw new Error(data.erreur);
  return data.aide as Aide;
}

// Réécrit la légende d'un post avec Gemini (bouton « Réécrire » de l'écran Post). Rien n'est enregistré :
// l'app enregistre quand Léa programme. Consignes : plus_court, plus_drole, question, plus_pro.
export async function reecrireLegende(
  supabase: SupabaseClient, ideeId: string, consigne: string, legende: string,
): Promise<{ legende: string; hashtags: string[] }> {
  // Le serveur répond en 40 s au plus ; au-delà, on rend la main plutôt que de laisser le bouton sur « … »
  const tropLong = new Promise<never>((_, non) => setTimeout(() => non(new Error("L'IA met trop de temps à répondre. Réessaie dans une minute.")), 50_000));
  const { data, error } = await Promise.race([
    supabase.functions.invoke(FONCTION_AIDES, { body: { idee_id: ideeId, action: "legende", consigne, legende } }), tropLong,
  ]);
  if (error) {
    const reponse = (error as { context?: unknown }).context;
    if (reponse instanceof Response) {
      const corps = await reponse.json().catch(() => null);
      if (corps?.erreur) throw new Error(corps.erreur);
    }
    throw new Error(error.message);
  }
  if (!data?.legende) throw new Error("Gemini n'a pas proposé de légende. Réessaie.");
  return data;
}

// Lance la recherche d'idées dans les comptes de référence de la niche (fonction chercher-idees).
// D'habitude, Make le fait chaque lundi ; ce bouton permet de le faire à la demande. Compter 5 à 60 secondes.
export async function chercherIdees(supabase: SupabaseClient): Promise<{ idees_creees: number; erreurs: Record<string, string> }> {
  let { data, error } = await supabase.functions.invoke(FONCTION_IDEES, { body: {} });
  const statut = (error as { context?: unknown } | null)?.context instanceof Response ? (error as { context: Response }).context.status : 0;
  if (error && statut === 404 && FONCTION_IDEES !== "chercher-idees") {
    ({ data, error } = await supabase.functions.invoke("chercher-idees", { body: {} }));
  }
  if (error) {
    const reponse = (error as { context?: unknown }).context;
    if (reponse instanceof Response) {
      const corps = await reponse.json().catch(() => null);
      if (corps?.erreur) throw new Error(corps.erreur);
    }
    throw new Error(error.message);
  }
  return { idees_creees: data?.idees_creees ?? 0, erreurs: data?.erreurs ?? {} };
}

// Le meilleur titre d'une idée : celui du storyboard (écrit par Gemini pour la marque), sinon celui de l'idée
export function titreIdee(idee: { titre: string; storyboard: string | null; composition_image: string | null }): string {
  return lireAide(idee)?.titre || idee.titre;
}

// Le lien de la vidéo d'origine (lien Instagram temporaire) : chaque carte du storyboard en montre un extrait en boucle
export async function lireSource(supabase: SupabaseClient, ideeId: string): Promise<{ video: string | null; image: string | null }> {
  const { data, error } = await supabase.functions.invoke(FONCTION_AIDES, { body: { idee_id: ideeId, action: "source" } });
  if (error || !data) return { video: null, image: null };
  return { video: data.video ?? null, image: data.image ?? null };
}
