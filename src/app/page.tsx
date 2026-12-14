"use client";
// La racine du site : envoie vers l'accueil si on est connecté, sinon vers la connexion.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Chargement } from "@/components/Protege";

export default function Racine() {
  const router = useRouter();
  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => router.replace(data.session ? "/accueil" : "/connexion"));
  }, [router]);
  return <Chargement />;
}
