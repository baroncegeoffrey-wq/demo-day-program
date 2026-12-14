"use client";
// E11 Profil : qui est la créatrice, et la déconnexion. Les réglages (E12 à E14) sont à construire.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran } from "@/components/ui/Ecran";
import { supabase } from "@/lib/supabase";

interface Profil {
  prenom: string | null; nom_marque: string | null; activite: string | null; cible: string | null;
  ton: string | null; compte_instagram: string | null; posts_par_semaine: number | null;
}

export default function PageProfil() {
  return <Protege>{() => <ProfilEcran />}</Protege>;
}

function ProfilEcran() {
  const router = useRouter();
  const [p, setP] = useState<Profil | null>(null);

  useEffect(() => {
    supabase().from("creatrice").select("prenom, nom_marque, activite, cible, ton, compte_instagram, posts_par_semaine")
      .maybeSingle().then(({ data }) => setP(data as Profil | null));
  }, []);

  async function deconnexion() {
    await supabase().auth.signOut();
    router.replace("/connexion");
  }

  if (!p) return <Ecran><Chargement /></Ecran>;

  const lignes: [string, string | number | null][] = [
    ["Marque", p.nom_marque], ["Activité", p.activite], ["Cible", p.cible], ["Ton", p.ton],
    ["Instagram", p.compte_instagram], ["Rythme", p.posts_par_semaine ? `${p.posts_par_semaine} posts par semaine` : null],
  ];

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Ton profil</p>
        <h1 className="mt-1 text-[28px] leading-tight">{p.prenom ?? "Toi"}, <em>ta marque</em></h1>
      </div>
      <dl className="card m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3">
        {lignes.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-extrabold text-muted">{k}</dt>
            <dd className="m-0">{v ?? <span className="text-muted">À compléter</span>}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto">
        <button className="btn btn-ghost" onClick={deconnexion}>Me déconnecter</button>
      </div>
    </Ecran>
  );
}
