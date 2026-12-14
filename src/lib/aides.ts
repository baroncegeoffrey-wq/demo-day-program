// Côté app : lire une aide déjà enregistrée, ou demander à la fonction Supabase de la générer.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Composition, Storyboard } from "../../supabase/functions/_shared/aides";

export type Aide = Storyboard | Composition;

// Lit storyboard / composition_image d'une idée (null si pas encore généré ou ancien format texte)
export function lireAide(idee: { storyboard: string | null; composition_image: string | null }): Aide | null {
  const brut = idee.storyboard ?? idee.composition_image;
  if (!brut) return null;
  try {
    const a = JSON.parse(brut);
    return a && (a.type === "video" || a.type === "photo") ? a : null;
  } catch {
    return null;
  }
}

// Demande à Gemini (via la fonction Supabase) de générer l'aide d'une idée gardée.
// Compter 10 à 40 secondes : afficher un écran d'attente.
export async function genererAide(supabase: SupabaseClient, ideeId: string, forcer = false): Promise<Aide> {
  const { data, error } = await supabase.functions.invoke("generer-aides", { body: { idee_id: ideeId, forcer } });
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
