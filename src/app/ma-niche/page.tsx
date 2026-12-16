"use client";
// « Ma niche » : la page de consultation de sa niche, ouverte depuis la carte « Ta niche · aperçu » du Profil.
// Elle n'analyse rien : elle relit ce qui est déjà enregistré (univers_marque, ses idées) et ses chiffres
// Instagram (lireStats), puis affiche le même écran que juste après l'analyse (« Ta niche, décryptée »).
// La niche reste fixe : elle ne change que si la créatrice touche « Modifier ma niche » (→ /niche?modifier=1 : une phrase pour guider la nouvelle analyse).
//
// Exemple : Léa ouvre son Profil, touche « Voir ma niche » → niche « céramique artisanale »,
// analysée le 14 déc., ses 4 meilleurs posts, ce qui cartonne chez @atelier.terre, les 8 comptes suivis.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Protege } from "@/components/Protege";
import { Barre, Ecran, Vide } from "@/components/ui/Ecran";
import { supabase, type Idee } from "@/lib/supabase";
import { lireStats, type StatsInsta } from "@/lib/stats";
import { NicheDecryptee, type ResultatNiche } from "@/app/niche/NicheDecryptee";

interface Univers {
  territoire_marque: string | null;
  niche: string | null;
  comptes_reference: string[] | null;
  date_analyse: string | null;
  nb_abonnes: number | null;
  bio: string | null;
}

export default function PageMaNiche() {
  return <Protege>{() => <MaNiche />}</Protege>;
}

function MaNiche() {
  const router = useRouter();
  const [res, setRes] = useState<ResultatNiche | null | undefined>(undefined); // undefined = en chargement, null = pas encore analysée
  const [date, setDate] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsInsta | null>(null);
  const [idees, setIdees] = useState<Idee[]>([]);

  useEffect(() => {
    const sb = supabase();
    (async () => {
      const [{ data: c }, { data: u }] = await Promise.all([
        sb.from("creatrice").select("compte_instagram").maybeSingle(),
        sb.from("univers_marque").select("territoire_marque, niche, comptes_reference, date_analyse, nb_abonnes, bio").maybeSingle(),
      ]);
      const univers = u as Univers | null;
      if (!univers?.niche) { setRes(null); return; }
      const compte = ((c?.compte_instagram as string | null) ?? "").replace(/^@/, "").trim();
      setDate(univers.date_analyse);
      setRes({
        compte_lu: true,
        profil: compte ? { username: compte, abonnes: univers.nb_abonnes ?? null, bio: univers.bio } : null,
        analyse: { nom_marque: "", activite: "", cible: "", ton: "", niche: univers.niche, territoire_marque: univers.territoire_marque ?? "" },
        comptes: (univers.comptes_reference ?? []).map((compte) => ({ compte, abonnes: null, nb_posts: null, raison: "" })),
        proposes: 0,
      });
      // Les chiffres Instagram arrivent après : la page s'affiche déjà avec la niche
      if (compte) lireStats(sb, compte).then(setStats);
    })();
    sb.from("idee").select("*").in("statut", ["proposee", "gardee"]).then(({ data }) => setIdees((data ?? []) as Idee[]));
  }, []);

  const surtitre = date
    ? `Analysée le ${new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`
    : "Ta niche";

  return (
    <Ecran barre={false} entete={false}>
      <Barre retour="/profil" titre="Ta niche" />
      {res === undefined && <p className="m-0 py-14 text-center text-muted">On relit ta niche…</p>}
      {res === null && (
        <Vide titre={<>Ta niche n&apos;est pas <em>encore analysée</em></>}
          texte="On lit ton compte Instagram et on trouve ta niche et les comptes à suivre. Environ 1 minute 30."
          action={<button className="btn" onClick={() => router.push("/niche")}>Analyser ma niche</button>} />
      )}
      {res && (
        <NicheDecryptee res={res} stats={stats} idees={idees} erreur={null} surtitre={surtitre} libelleRefaire="Modifier ma niche"
          onIdees={() => router.push("/idees")} onRefaire={() => router.push("/niche?modifier=1")} />
      )}
    </Ecran>
  );
}
