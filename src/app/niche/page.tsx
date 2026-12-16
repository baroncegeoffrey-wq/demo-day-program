"use client";
// « Trouve ma niche » : la première chose qu'une nouvelle créatrice fait dans l'app.
// D'abord « On fait connaissance ? » (FaireConnaissance.tsx) : son compte Instagram connecté, son rythme, son site.
// Puis l'app lit son compte, Gemini trouve sa niche et des comptes à suivre (vérifiés un par un),
// et on cherche tout de suite ses premières idées.
//
// Exemple : Léa connecte @atelierlea → niche « céramique artisanale », 8 comptes de référence,
// puis « 6 idées trouvées » et elle arrive sur l'écran Idées.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Protege } from "@/components/Protege";
import { Ecran } from "@/components/ui/Ecran";
import { supabase } from "@/lib/supabase";
import { chercherIdees } from "@/lib/aides";
import { FaireConnaissance } from "./FaireConnaissance";
import { NicheDecryptee, type ResultatNiche } from "./NicheDecryptee";
import { lireStats, type StatsInsta } from "@/lib/stats";
import type { Idee } from "@/lib/supabase";

type Resultat = ResultatNiche;

const ETAPES = ["On lit ton compte Instagram", "Gemini cherche ta niche et des comptes à suivre", "On vérifie chaque compte sur Instagram", "On enregistre ton univers"];
const ETAPES_IDEES = ["On regarde leurs derniers Reels", "On garde ceux qui font mieux que d'habitude", "Gemini trie ce que tu peux refaire"];


export default function PageNiche() {
  return <Protege>{() => <Niche />}</Protege>;
}

function Niche() {
  const router = useRouter();
  const [siteEnAttente, setSiteEnAttente] = useState(false);
  const [phase, setPhase] = useState<"saisie" | "analyse" | "resultat" | "idees">("saisie");
  const [etape, setEtape] = useState(0);
  const [res, setRes] = useState<Resultat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsInsta | null>(null); // ses chiffres Instagram, lus pendant l'analyse
  const [idees, setIdees] = useState<Idee[]>([]);             // les idées déjà trouvées (« Ce qui cartonne chez les autres »)

  // Les étapes défilent pendant que le serveur travaille
  useEffect(() => {
    if (phase !== "analyse" && phase !== "idees") return;
    const n = phase === "analyse" ? ETAPES.length : ETAPES_IDEES.length;
    // en analyse, l'étape 2 (Gemini) est longue : on y reste jusqu'à la réponse
    const t = setInterval(() => setEtape((e) => (phase === "analyse" && e >= 1 ? e : Math.min(e + 1, n - 1))), 6000);
    return () => clearInterval(t);
  }, [phase]);

  async function analyser(compte: string) {
    setErreur(null); setEtape(0); setPhase("analyse");
    const sb = supabase();
    // En même temps que l'analyse : ses chiffres, et les idées qu'elle a peut-être déjà
    lireStats(sb, compte).then(setStats);
    sb.from("idee").select("*").in("statut", ["proposee", "gardee"]).then(({ data }) => setIdees((data ?? []) as Idee[]));
    const appeler = async (body: Record<string, unknown>) => {
      const { data, error } = await sb.functions.invoke("analyser-compte", { body });
      let msg = data?.erreur as string | undefined;
      const rep = (error as { context?: unknown } | null)?.context;
      if (!msg && rep instanceof Response) msg = (await rep.json().catch(() => null))?.erreur;
      if (error || msg) throw new Error(msg ?? "L'analyse n'a pas marché. Réessaie dans une minute.");
      return data;
    };
    let data;
    try {
      const a = await appeler({ etape: "analyse", instagram: compte });
      setEtape(2);
      data = await appeler({ etape: "verifier", instagram: compte, analyse: a.analyse, profil: a.profil });
    } catch (e) {
      setErreur((e as Error).message); setPhase("saisie"); return;
    }
    setRes(data as Resultat); setPhase("resultat");
  }

  async function retirer(compte: string) {
    if (!res) return;
    const comptes = res.comptes.filter((c) => c.compte !== compte);
    setRes({ ...res, comptes }); // la liste est enregistrée au moment de chercher les idées
  }

  async function lancerIdees() {
    if (!res) return;
    setErreur(null); setEtape(0); setPhase("idees");
    try {
      // La liste à jour (sans les comptes retirés) est enregistrée par le serveur (univers_marque est en lecture seule pour l'app)
      await supabase().functions.invoke("analyser-compte", { body: { garder: res.comptes.map((c) => c.compte) } });
      const r = await chercherIdees(supabase());
      router.push(r.idees_creees > 0 ? "/idees" : "/accueil");
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e)); setPhase("resultat");
    }
  }

  if (phase === "analyse" || phase === "idees") {
    const liste = phase === "analyse" ? ETAPES : ETAPES_IDEES;
    return (
      <Ecran barre={false}>
        <div className="flex flex-1 flex-col justify-center gap-6">
          <div>
            <p className="eyebrow !text-lagoon">✦ {phase === "analyse" ? "Trouve ma niche" : "Tes premières idées"}</p>
            <h1 className="mt-1 text-[30px] leading-tight">{phase === "analyse" ? <>On apprend à <em>te connaître</em></> : <>On fouille <em>ta niche</em></>}</h1>
            <p className="mt-1 text-sm text-muted">Environ {phase === "analyse" ? "1 minute 30" : "40 secondes"}. Reste sur cet écran.</p>
            {phase === "analyse" && siteEnAttente && <p className="m-0 mt-1 text-[12px] text-muted">Ton site n&apos;a pas pu être enregistré pour l&apos;instant : tu pourras l&apos;ajouter plus tard.</p>}
          </div>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {liste.map((l, i) => (
              <li key={l} className={`flex items-center gap-3 text-[16px] transition ${i <= etape ? "text-plum" : "text-muted/50"}`}>
                <span className={`grid h-8 w-8 flex-none place-items-center rounded-full text-sm font-extrabold ${i < etape ? "bg-lagoon text-white" : i === etape ? "animate-pulse bg-plum text-cream" : "bg-line"}`}>
                  {i < etape ? "✓" : i + 1}
                </span>
                <span className={i === etape ? "font-extrabold" : ""}>{l}</span>
              </li>
            ))}
          </ol>
        </div>
      </Ecran>
    );
  }

  if (phase === "resultat" && res) {
    return (
      <Ecran barre={false}>
        <NicheDecryptee res={res} stats={stats} idees={idees} erreur={erreur}
          onRetirer={retirer} onIdees={lancerIdees} onRefaire={() => setPhase("saisie")} />
      </Ecran>
    );
  }

  return (
    <Ecran barre={false}>
      <FaireConnaissance onAnalyser={(compte, attente) => { setSiteEnAttente(attente); analyser(compte); }} />
      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}
    </Ecran>
  );
}
