"use client";
// Entoure une page réservée aux créatrices connectées. Sinon, renvoie vers /connexion.

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export function Protege({ children }: { children: (session: Session) => ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === null) router.replace("/connexion");
  }, [session, router]);

  if (!session) return <Chargement texte="Connexion..." />;
  return <>{children(session)}</>;
}

export function Chargement({ texte = "Chargement..." }: { texte?: string }) {
  return <div className="flex min-h-[40dvh] flex-1 items-center justify-center text-sm font-bold text-muted">{texte}</div>;
}
