"use client";
// « Trouve ma niche » : la première chose qu'une nouvelle créatrice fait dans l'app.
// Elle tape son @Instagram (ou dit ce qu'elle fait), l'app lit son compte, Gemini trouve sa niche
// et des comptes à suivre (vérifiés un par un), puis on cherche tout de suite ses premières idées.
//
// Exemple : Léa tape @atelierlea → niche « céramique artisanale », 8 comptes de référence,
// puis « 6 idées trouvées » et elle arrive sur l'écran Idées.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Protege } from "@/components/Protege";
import { Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { chercherIdees } from "@/lib/aides";

interface Resultat {
  compte_lu: boolean;
  profil: { username: string; abonnes: number | null; bio: string | null } | null;
  analyse: { nom_marque: string; activite: string; cible: string; ton: string; niche: string; territoire_marque: string };
  comptes: { compte: string; abonnes: number; nb_posts: number; raison: string }[];
  proposes: number;
}

const ETAPES = ["On lit ton compte Instagram", "Gemini cherche ta niche et des comptes à suivre", "On vérifie chaque compte sur Instagram", "On enregistre ton univers"];
const ETAPES_IDEES = ["On regarde leurs derniers Reels", "On garde ceux qui font mieux que d'habitude", "Gemini trie ce que tu peux refaire"];

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".0", "")} M` : n >= 1000 ? `${Math.round(n / 1000)} k` : String(n));

export default function PageNiche() {
  return <Protege>{() => <Niche />}</Protege>;
}

function Niche() {
  const router = useRouter();
  const [insta, setInsta] = useState("");
  const [description, setDescription] = useState("");
  const [phase, setPhase] = useState<"saisie" | "analyse" | "resultat" | "idees">("saisie");
  const [etape, setEtape] = useState(0);
  const [res, setRes] = useState<Resultat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    supabase().from("creatrice").select("compte_instagram, activite").maybeSingle()
      .then(({ data }) => { if (data?.compte_instagram) setInsta(data.compte_instagram); if (data?.activite) setDescription(data.activite); });
  }, []);

  // Les étapes défilent pendant que le serveur travaille
  useEffect(() => {
    if (phase !== "analyse" && phase !== "idees") return;
    const n = phase === "analyse" ? ETAPES.length : ETAPES_IDEES.length;
    // en analyse, l'étape 2 (Gemini) est longue : on y reste jusqu'à la réponse
    const t = setInterval(() => setEtape((e) => (phase === "analyse" && e >= 1 ? e : Math.min(e + 1, n - 1))), 6000);
    return () => clearInterval(t);
  }, [phase]);

  async function analyser() {
    setErreur(null); setEtape(0); setPhase("analyse");
    const sb = supabase();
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
      const a = await appeler({ etape: "analyse", instagram: insta || undefined, description: description || undefined });
      setEtape(2);
      data = await appeler({ etape: "verifier", instagram: insta || undefined, analyse: a.analyse, profil: a.profil });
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
    const a = res.analyse;
    return (
      <Ecran>
        <div>
          <p className="eyebrow !text-lagoon">✦ Ta niche</p>
          <h1 className="mt-1 text-[30px] leading-tight"><em>{a.niche}</em></h1>
          {res.profil && <p className="mt-1 text-sm text-muted">D&apos;après @{res.profil.username}{res.profil.abonnes ? `, ${k(res.profil.abonnes)} abonnés` : ""}</p>}
          {!res.compte_lu && <p className="mt-1 text-sm text-muted">Ton compte n&apos;est pas lisible (compte perso ?) : analyse faite à partir de ta description.</p>}
        </div>

        <section className="card flex flex-col gap-2 !p-4 text-[15px]">
          <p className="m-0"><b>Tu vends :</b> {a.activite}</p>
          <p className="m-0"><b>Pour :</b> {a.cible}</p>
          <p className="m-0"><b>Ton ton :</b> {a.ton}</p>
          <p className="m-0 text-muted">{a.territoire_marque}</p>
        </section>

        <div className="flex items-end justify-between">
          <div>
            <p className="eyebrow">Tes comptes d&apos;inspiration</p>
            <p className="m-0 text-[13px] text-muted">{res.comptes.length} vérifiés sur {res.proposes} proposés. Chaque lundi, on regarde ce qui marche chez eux.</p>
          </div>
        </div>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {res.comptes.map((c) => (
            <li key={c.compte} className="card flex items-center gap-3 !p-3">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-plum font-titre text-cream">{c.compte[0]?.toUpperCase()}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <a href={`https://www.instagram.com/${c.compte}/`} target="_blank" rel="noreferrer" className="truncate font-extrabold">@{c.compte}</a>
                <span className="truncate text-[12px] text-muted">{k(c.abonnes)} abonnés{c.raison ? ` · ${c.raison}` : ""}</span>
              </span>
              <button onClick={() => retirer(c.compte)} aria-label={`Retirer @${c.compte}`} className="grid h-9 w-9 place-items-center rounded-full text-muted">×</button>
            </li>
          ))}
        </ul>
        {!res.comptes.length && <p className="insight m-0">Aucun compte vérifié. Ajoute une phrase sur ce que tu fais et relance.</p>}
        {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

        <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
          <button className="btn" disabled={!res.comptes.length} onClick={lancerIdees}>Trouver mes premières idées <Icone nom="fleche" taille={18} /></button>
          <button className="lien self-center py-2 text-sm" onClick={() => setPhase("saisie")}>Refaire l&apos;analyse</button>
        </div>
      </Ecran>
    );
  }

  return (
    <Ecran>
      <div>
        <p className="eyebrow !text-lagoon">✦ Trouve ma niche</p>
        <h1 className="mt-1 text-[30px] leading-tight">Montre-nous <em>ton compte</em></h1>
        <p className="mt-1 text-sm text-muted">On lit ton Instagram, on trouve ta niche et les comptes qui cartonnent chez toi. Ensuite, les idées arrivent toutes seules.</p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-extrabold">Ton Instagram</span>
        <input className="champ" placeholder="@atelierlea" value={insta} autoCapitalize="none" autoCorrect="off" onChange={(e) => setInsta(e.target.value)} />
        <span className="text-[12px] text-muted">Un compte pro ou créateur (c&apos;est gratuit dans les réglages Instagram).</span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-[15px] font-extrabold">Ce que tu fais <span className="text-[13px] font-semibold text-muted">facultatif</span></span>
        <textarea className="champ min-h-20" placeholder="Ex. : je fais des bougies parfumées à la main" value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}
      <div className="sticky bottom-24 z-20 -mx-5 mt-auto bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        <button className="btn" disabled={!insta.trim() && !description.trim()} onClick={analyser}>✦ Analyser mon compte</button>
      </div>
    </Ecran>
  );
}
