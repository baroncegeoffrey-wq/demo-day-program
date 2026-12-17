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
import { Barre, Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { chercherIdees, sansNomIA } from "@/lib/aides";
import { FaireConnaissance } from "./FaireConnaissance";
import { NicheDecryptee, type ResultatNiche } from "./NicheDecryptee";
import { lireStats, type StatsInsta } from "@/lib/stats";
import type { Idee } from "@/lib/supabase";

type Resultat = ResultatNiche;

// L'analyse passe par la copie de test (30 comptes candidats, seuil de taille, 12 comptes au plus).
// Pas de repli vers analyser-compte en ligne : si la copie manque, on le dit clairement.
const FONCTION_NICHE = "analyser-compte-dev";
const MANQUE = "L'analyse de niche n'est pas encore installée (fonction analyser-compte-dev introuvable). Préviens l'équipe.";

const ETAPES = ["On lit ton compte Instagram", "Program cherche ta niche et des comptes à suivre", "On vérifie chaque compte sur Instagram", "On enregistre ton univers"];
const ETAPES_IDEES = ["On regarde leurs derniers Reels", "On garde ceux qui font mieux que d'habitude", "Program trie ce que tu peux refaire"];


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
  // « Modifier ma niche » (/niche?modifier=1, depuis Ma niche) : sa niche actuelle et une phrase pour guider la nouvelle analyse
  const [modif, setModif] = useState<{ compte: string; niche: string | null } | null>(null);
  const [phrase, setPhrase] = useState("");
  const [compteAnalyse, setCompteAnalyse] = useState(""); // le compte de la dernière analyse
  const [rectifiee, setRectifiee] = useState(false); // la dernière analyse a été guidée par sa phrase

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("modifier") !== "1") return;
    const sb = supabase();
    Promise.all([
      sb.from("creatrice").select("compte_instagram").maybeSingle(),
      sb.from("univers_marque").select("niche").maybeSingle(),
    ]).then(([{ data: c }, { data: u }]) => {
      const compte = ((c?.compte_instagram as string | null) ?? "").replace(/^@/, "").trim();
      if (compte) setModif({ compte, niche: (u?.niche as string | null) ?? null });
    });
  }, []);

  // Les étapes défilent pendant que le serveur travaille
  useEffect(() => {
    if (phase !== "analyse" && phase !== "idees") return;
    const n = phase === "analyse" ? ETAPES.length : ETAPES_IDEES.length;
    // en analyse, l'étape 2 (Gemini) est longue : on y reste jusqu'à la réponse
    const t = setInterval(() => setEtape((e) => (phase === "analyse" && e >= 1 ? e : Math.min(e + 1, n - 1))), 6000);
    return () => clearInterval(t);
  }, [phase]);

  async function analyser(compte: string, description?: string) {
    setErreur(null); setEtape(0); setPhase("analyse");
    const sb = supabase();
    // En même temps que l'analyse : ses chiffres, et les idées qu'elle a peut-être déjà
    lireStats(sb, compte).then(setStats);
    sb.from("idee").select("*").in("statut", ["proposee", "gardee"]).then(({ data }) => setIdees((data ?? []) as Idee[]));
    const appeler = async (body: Record<string, unknown>) => {
      const { data, error } = await sb.functions.invoke(FONCTION_NICHE, { body });
      let msg = data?.erreur as string | undefined;
      const rep = (error as { context?: unknown } | null)?.context;
      if (!msg && rep instanceof Response) msg = (await rep.json().catch(() => null))?.erreur ?? (rep.status === 404 ? MANQUE : undefined);
      if (error || msg) throw new Error(msg ? sansNomIA(msg) : "L'analyse n'a pas marché. Réessaie dans une minute.");
      return data;
    };
    let data;
    try {
      // Sa phrase passe avant sa bio et ses posts : la fonction la donne à Gemini comme « ce qu'elle dit faire »
      // (400 caractères au plus), on lui dit donc ici qu'elle corrige l'analyse précédente.
      const corrige = description ? `CORRECTION, prioritaire sur sa bio et ses posts : ${description}`.slice(0, 400) : null;
      const a = await appeler({ etape: "analyse", instagram: compte, ...(corrige ? { description: corrige } : {}) });
      setEtape(2);
      data = await appeler({ etape: "verifier", instagram: compte, analyse: a.analyse, profil: a.profil });
    } catch (e) {
      setErreur((e as Error).message); setPhase("saisie"); return;
    }
    setCompteAnalyse(compte); setRectifiee(!!description); setRes(data as Resultat); setPhase("resultat");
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
      const { error: eG } = await supabase().functions.invoke(FONCTION_NICHE, { body: { garder: res.comptes.map((c) => c.compte) } });
      const rep = (eG as { context?: unknown } | null)?.context;
      if (rep instanceof Response && rep.status === 404) throw new Error(MANQUE);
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
            <p className="mt-1 text-sm text-muted">Environ {phase === "analyse" ? "1 minute 30" : "2 minutes"}. Reste sur cet écran.</p>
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
          onRetirer={retirer} onIdees={lancerIdees}
          surtitre={rectifiee ? "Niche rectifiée" : undefined}
          avertissement={rectifiee ? "Ton contenu Instagram ne correspond pas tout à fait à ce que tu fais. Voici ta niche sur la base de ta description." : undefined}
          libelleRefaire="L'analyse n'a pas trouvé la bonne niche ? Modifier ma niche"
          onRefaire={() => { setModif({ compte: compteAnalyse, niche: res.analyse.niche }); setPhrase(""); setPhase("saisie"); }} />
      </Ecran>
    );
  }

  if (modif) {
    return (
      <Ecran barre={false} entete={false}>
        <Barre retour="/ma-niche" titre="Modifier ma niche" />
        <div>
          <p className="eyebrow !text-lagoon">✦ Ta niche actuelle</p>
          <h1 className="mt-1 font-serif text-[30px] italic leading-tight">{modif.niche ?? "Pas encore trouvée"}</h1>
          <p className="mt-2 text-[15px] text-plum/80">Pas tout à fait ça ? Dis-nous en une phrase ce que tu fais et pour qui. On relance l&apos;analyse de @{modif.compte} en partant de ta phrase : ta niche et les comptes suivis seront recalculés.</p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-extrabold">Ta niche, avec tes mots</span>
          <textarea className="champ min-h-28 py-3" maxLength={330} value={phrase} onChange={(e) => setPhrase(e.target.value)}
            placeholder="Ex. : des tenues de sport assorties pour les couples qui s'entraînent ensemble, surtout Hyrox et CrossFit" />
        </label>
        {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}
        <div className="sticky bottom-0 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-4 pt-5">
          <button className="btn" disabled={phrase.trim().length < 10} onClick={() => analyser(modif.compte, phrase.trim())}>
            Relancer l&apos;analyse <Icone nom="fleche" taille={18} />
          </button>
          <button className="lien self-center py-2 text-sm" onClick={() => analyser(modif.compte)}>
            Revenir à l&apos;analyse de mon Instagram
          </button>
        </div>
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
