"use client";
// Page d'accueil : envoie vers les idées si on est connecté, sinon vers la connexion.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Chargement } from "@/components/Protege";

export default function Accueil() {
  const router = useRouter();
  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => router.replace(data.session ? "/idees" : "/connexion"));
  }, [router]);
  return <Chargement />;
}
