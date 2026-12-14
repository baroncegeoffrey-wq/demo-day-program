"use client";
// Connexion et inscription. À l'inscription, le prénom est passé au trigger a_l_inscription,
// qui crée la ligne creatrice tout seul.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Connexion() {
  const router = useRouter();
  const [mode, setMode] = useState<"connexion" | "inscription">("connexion");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [prenom, setPrenom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (!email || !motDePasse || (mode === "inscription" && !prenom)) {
      setErreur("Remplis tous les champs.");
      return;
    }
    setEnvoi(true);
    const sb = supabase();
    const { error } = mode === "connexion"
      ? await sb.auth.signInWithPassword({ email, password: motDePasse })
      : await sb.auth.signUp({ email, password: motDePasse, options: { data: { prenom } } });
    setEnvoi(false);
    if (error) { setErreur(error.message === "Invalid login credentials" ? "Email ou mot de passe incorrect." : error.message); return; }
    router.replace("/idees");
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-end gap-6 p-6 pb-10">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">Program</h1>
        <p className="mt-2 opacity-70">Ton Insta prêt pour le mois, avec tes vraies photos et vidéos.</p>
      </div>

      <form onSubmit={valider} className="flex flex-col gap-3">
        {mode === "inscription" && (
          <input className="h-12 rounded-xl border border-black/15 bg-transparent px-4 dark:border-white/20" placeholder="Prénom"
            value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="given-name" />
        )}
        <input className="h-12 rounded-xl border border-black/15 bg-transparent px-4 dark:border-white/20" placeholder="email@exemple.fr"
          type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <input className="h-12 rounded-xl border border-black/15 bg-transparent px-4 dark:border-white/20" placeholder="Mot de passe"
          type="password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
          autoComplete={mode === "connexion" ? "current-password" : "new-password"} />
        {erreur && <p className="text-sm text-red-600">{erreur}</p>}
        <button disabled={envoi} className="h-14 rounded-2xl bg-black text-base font-medium text-white disabled:opacity-60 dark:bg-white dark:text-black">
          {envoi ? "..." : mode === "connexion" ? "Se connecter" : "Créer mon compte"}
        </button>
      </form>

      <button className="text-sm underline opacity-70" onClick={() => { setMode(mode === "connexion" ? "inscription" : "connexion"); setErreur(null); }}>
        {mode === "connexion" ? "Pas encore de compte ? Inscris-toi" : "Déjà un compte ? Connecte-toi"}
      </button>
    </main>
  );
}
