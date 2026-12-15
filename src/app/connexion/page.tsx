"use client";
// Connexion et inscription (design du prototype V1). À l'inscription, le prénom est passé
// au trigger a_l_inscription, qui crée la ligne creatrice tout seul.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Logo } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";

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
      : await sb.auth.signUp({ email, password: motDePasse, options: { data: { prenom }, emailRedirectTo: `${window.location.origin}/accueil` } });
    setEnvoi(false);
    if (error) { setErreur(error.message === "Invalid login credentials" ? "Email ou mot de passe incorrect." : error.message); return; }
    router.replace("/accueil");
  }

  return (
    <main className="apparait mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 pb-8 pt-5">
      <Logo />

      <div className="mt-6">
        <p className="eyebrow">{mode === "connexion" ? "Content de te revoir" : "Bienvenue"}</p>
        <h1 className="mt-1 text-[36px] leading-[1.05]">
          {mode === "connexion" ? <>On s&apos;y <em className="block text-[40px]">remet ?</em></> : <>On fait <em className="block text-[40px]">connaissance ?</em></>}
        </h1>
        <p className="mt-3 text-muted">Chaque lundi, des idées qui marchent dans ta niche. Un plan de tournage pour chacune. Ton post prêt à publier.</p>
      </div>

      <form onSubmit={valider} className="flex flex-1 flex-col gap-3">
        {mode === "inscription" && (
          <label className="flex flex-col gap-1.5 text-[15px] font-extrabold">Ton prénom
            <input className="champ" placeholder="Léa" value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="given-name" />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-[15px] font-extrabold">Ton email
          <input className="champ" placeholder="lea@atelierlea.fr" type="email" value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="flex flex-col gap-1.5 text-[15px] font-extrabold">Ton mot de passe
          <input className="champ" placeholder="••••••••" type="password" value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)} autoComplete={mode === "connexion" ? "current-password" : "new-password"} />
        </label>

        {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

        <div className="mt-auto flex flex-col gap-2 pt-4">
          <button disabled={envoi} className="btn">
            {envoi ? "Un instant..." : mode === "connexion" ? "Me connecter" : "Créer mon compte"} {!envoi && <Icone nom="fleche" taille={18} />}
          </button>
          <button type="button" className="lien self-center py-2.5" onClick={() => { setMode(mode === "connexion" ? "inscription" : "connexion"); setErreur(null); }}>
            {mode === "connexion" ? "Pas encore de compte ? Inscris-toi" : "Déjà un compte ? Connecte-toi"}
          </button>
        </div>
      </form>
    </main>
  );
}
