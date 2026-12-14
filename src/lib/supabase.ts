// Le client Supabase côté navigateur.
// Il utilise la clé publique (anon) : la sécurité est assurée par la RLS de la base.
// Créé à la première utilisation (et pas au chargement du fichier) pour que la compilation marche sans variables.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !cle) {
    throw new Error("Variables manquantes : NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY (voir .env.example).");
  }
  client = createClient(url, cle);
  return client;
}

// Les lignes de la table idee, telles que l'app les lit
export interface Idee {
  id: string;
  creatrice_id: string;
  url_post: string;
  compte_source: string;
  format: string;
  ambiance: string | null;
  nb_jaime: number | null;
  nb_vues: number | null;
  titre: string;
  pourquoi_proposee: string;
  semaine: string;
  statut: "proposee" | "gardee" | "ecartee";
  jour_prevu: string | null;
  storyboard: string | null;
  composition_image: string | null;
}
