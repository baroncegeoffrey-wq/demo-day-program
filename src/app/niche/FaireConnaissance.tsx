"use client";
// « On fait connaissance ? » : le premier écran d'une nouvelle créatrice, avant l'analyse de sa niche.
//
//   1. Ton compte Instagram (obligatoire) : « @ » fixe, « Connecter » lit le profil public (analyser-compte-dev, etape « lire »)
//   2. Ton rythme : − / + de 1 à 7 (3 par défaut), enregistré dans creatrice.posts_par_semaine
//   3. Ton site internet (facultatif) : creatrice.site_web
//   4. « Tes données restent à toi »
//   5. « Analyser mon univers → » : enregistre tout, puis lance l'analyse actuelle
//
// Exemple : Léa tape atelierlea, touche « Connecter » → « ✓ Connecté · Atelier Léa · 2,4 k abonnés »,
// garde 3 posts par semaine, tape atelierlea.fr, puis « Analyser mon univers ».

import { useCallback, useEffect, useState } from "react";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { sansNomIA } from "@/lib/aides";

// La copie de test : la version en ligne d'analyser-compte ne connaît pas « lire »
const FONCTION_LIRE = "analyser-compte-dev";

export interface CompteLu { username: string; nom: string | null; photo: string | null; abonnes: number | null; nb_posts: number | null }

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".0", "").replace(".", ",")} M` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "").replace(".", ",")} k` : String(n));
// On garde seulement le nom : sans @, sans adresse, sans espace
const nettoyer = (x: string) => x.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@+/, "").split(/[/?#\s]/)[0].toLowerCase();

type Etat =
  | { t: "vide" }
  | { t: "lecture" }
  | { t: "connecte"; compte: CompteLu }
  | { t: "introuvable" }
  | { t: "erreur"; message: string };

export function FaireConnaissance({ onAnalyser }: { onAnalyser: (instagram: string, siteEnAttente: boolean) => void }) {
  const [nom, setNom] = useState("");
  const [etat, setEtat] = useState<Etat>({ t: "vide" });
  const [rythme, setRythme] = useState(3);
  const [site, setSite] = useState("");
  const [aide, setAide] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const connecter = useCallback(async (valeur: string) => {
    const n = nettoyer(valeur);
    if (!n) return;
    setEtat({ t: "lecture" });
    const { data, error } = await supabase().functions.invoke(FONCTION_LIRE, { body: { etape: "lire", instagram: n } });
    if (!error && data?.compte) { setEtat({ t: "connecte", compte: data.compte as CompteLu }); return; }
    const rep = (error as { context?: unknown } | null)?.context;
    const statut = rep instanceof Response ? rep.status : 0;
    const corps = rep instanceof Response ? await rep.json().catch(() => null) : null;
    if (corps?.erreur === "introuvable") setEtat({ t: "introuvable" });
    // 404 sans notre message : la fonction de test n'est pas déployée. Pas de repli vers la version en ligne.
    else if (statut === 404) setEtat({ t: "erreur", message: "La connexion Instagram n'est pas encore installée (fonction analyser-compte-dev introuvable). Préviens l'équipe." });
    else if (statut === 401) setEtat({ t: "erreur", message: "Ta session a expiré : déconnecte-toi puis reconnecte-toi." });
    else setEtat({ t: "erreur", message: corps?.erreur ? sansNomIA(corps.erreur) : "Instagram ne répond pas. Réessaie dans un instant." });
  }, []);

  // Préremplissage : ce qu'elle a déjà donné (compte, rythme, site), en une seule lecture de sa ligne.
  // « * » lit toutes les colonnes qui existent : pas d'erreur si site_web manquait encore.
  // Le site ne remplace jamais ce qu'elle aurait déjà commencé à taper.
  // Ex. Naali revient sur /niche : @naali_fr se reconnecte, rythme 3, site « naali.fr ».
  useEffect(() => {
    supabase().from("creatrice").select("*").maybeSingle().then(({ data, error }) => {
      if (error) { console.warn("Préremplissage du profil impossible :", error.message); return; }
      const ligne = (data ?? {}) as { compte_instagram?: string | null; posts_par_semaine?: number | null; site_web?: string | null };
      if (ligne.posts_par_semaine) setRythme(Math.min(7, Math.max(1, ligne.posts_par_semaine)));
      if (ligne.site_web) setSite((s) => s || ligne.site_web!);
      const n = ligne.compte_instagram ? nettoyer(ligne.compte_instagram) : "";
      if (n) { setNom(n); connecter(n); }
    });
  }, [connecter]);

  async function analyser() {
    if (etat.t !== "connecte") return;
    setEnvoi(true); setErreur(null);
    const sb = supabase();
    const { data: u } = await sb.auth.getUser();
    const id = u.user?.id;
    if (!id) { setErreur("Ta session a expiré : reconnecte-toi."); setEnvoi(false); return; }
    const compte = "@" + etat.compte.username;
    const { error } = await sb.from("creatrice").update({ compte_instagram: compte, posts_par_semaine: rythme }).eq("id", id);
    if (error) {
      setErreur(error.code === "23505" ? `Le compte ${compte} est déjà utilisé par une autre créatrice.` : "On n'a pas pu enregistrer ton profil : " + error.message);
      setEnvoi(false); return;
    }
    // Le site ne bloque jamais la suite (colonne absente tant que la migration n'est pas appliquée)
    const s = site.trim();
    const { error: eSite } = await sb.from("creatrice").update({ site_web: s || null }).eq("id", id);
    onAnalyser(etat.compte.username, !!eSite && !!s);
  }

  const connecte = etat.t === "connecte";

  return (
    <>
      <div>
        <p className="eyebrow !text-lagoon">✦ Bienvenue</p>
        <h1 className="mt-1 text-[30px] leading-tight">On fait <em>connaissance</em> ?</h1>
        <p className="mt-1 text-sm text-muted">Trois questions, puis on trouve ta niche et tes premières idées.</p>
      </div>

      {/* 1. Le compte Instagram */}
      <section className="flex flex-col gap-1.5">
        <label htmlFor="insta" className="text-[15px] font-extrabold">Ton compte Instagram</label>
        <div className="flex gap-2">
          <div className={`champ flex flex-1 items-center !px-0 ${connecte ? "!border-lagoon" : ""}`}>
            <span className="pl-3.5 pr-0.5 text-muted" aria-hidden>@</span>
            <input id="insta" className="h-full min-w-0 flex-1 bg-transparent pr-3 outline-none" placeholder="atelierlea"
              value={nom} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url" enterKeyHint="go"
              onChange={(e) => { setNom(e.target.value.replace(/@/g, "").replace(/\s/g, "")); if (etat.t !== "vide") setEtat({ t: "vide" }); }}
              onKeyDown={(e) => { if (e.key === "Enter") connecter(nom); }} />
          </div>
          {!connecte && (
            <button type="button" className="btn !w-auto flex-none px-4" disabled={!nettoyer(nom) || etat.t === "lecture"} onClick={() => connecter(nom)}>
              {etat.t === "lecture" ? "…" : "Connecter"}
            </button>
          )}
        </div>

        {etat.t === "connecte" && (
          <div className="card flex items-center gap-3 !border-lagoon !bg-soft !p-3">
            {etat.compte.photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={etat.compte.photo} alt="" className="h-11 w-11 flex-none rounded-full object-cover" />
              : <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-plum font-titre text-cream">{etat.compte.username[0]?.toUpperCase()}</span>}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[13px] font-extrabold text-lagoon">✓ Connecté</span>
              <span className="truncate font-extrabold">{etat.compte.nom || "@" + etat.compte.username}</span>
              <span className="truncate text-[12px] text-muted">
                @{etat.compte.username}{etat.compte.abonnes !== null ? ` · ${k(etat.compte.abonnes)} abonnés` : ""}
              </span>
            </span>
            <button type="button" className="lien flex-none py-2 text-sm" onClick={() => { setEtat({ t: "vide" }); document.getElementById("insta")?.focus(); }}>Changer</button>
          </div>
        )}
        {etat.t === "introuvable" && (
          <div className="insight m-0 flex flex-col gap-1 !border-plum text-[14px]">
            <b>On ne trouve pas @{nettoyer(nom)}.</b>
            <span>Vérifie l&apos;orthographe. Si c&apos;est bien ton compte, il est sans doute personnel ou privé : on ne peut lire que les comptes pro.</span>
            <span><b>Passer en compte pro</b> (gratuit, 1 minute) : dans Instagram, ton profil › ☰ › Type de compte et outils › Passer à un compte professionnel. Puis touche à nouveau « Connecter ».</span>
          </div>
        )}
        {etat.t === "erreur" && <p className="insight m-0 !border-plum text-[14px]">{etat.message}</p>}

        <p className="m-0 text-[12px] text-muted">Nous analysons uniquement tes publications publiques.</p>
        <button type="button" onClick={() => setAide((x) => !x)} aria-expanded={aide} className="lien self-start py-1 text-[13px]">
          Comment ça marche ? {aide ? "▴" : "▾"}
        </button>
        {aide && (
          <div className="card flex flex-col gap-1.5 !p-3 text-[13px] leading-snug">
            <p className="m-0">On lit ta bio et tes dernières publications publiques, comme n&apos;importe quel visiteur. Pas de mot de passe, pas de connexion Facebook.</p>
            <p className="m-0">On y trouve ta niche et les comptes qui marchent chez toi. Chaque lundi, on regarde ce qui cartonne chez eux pour te proposer des idées.</p>
            <p className="m-0">Il faut un compte <b>pro ou créateur</b> : Instagram ne montre pas les comptes personnels.</p>
          </div>
        )}
      </section>

      {/* 2. Le rythme */}
      <section className="flex flex-col gap-1.5">
        <span className="text-[15px] font-extrabold">Ton rythme de publication</span>
        <div className="card flex items-center justify-between !p-2">
          <button type="button" aria-label="Un post de moins" disabled={rythme <= 1} onClick={() => setRythme((r) => Math.max(1, r - 1))}
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-cream text-2xl font-bold text-plum disabled:opacity-35">−</button>
          <span className="text-center" aria-live="polite">
            <b className="font-titre text-[26px] text-plum">{rythme}</b> <span className="text-[15px] font-bold">post{rythme > 1 ? "s" : ""} par semaine</span>
          </span>
          <button type="button" aria-label="Un post de plus" disabled={rythme >= 7} onClick={() => setRythme((r) => Math.min(7, r + 1))}
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-cream text-2xl font-bold text-plum disabled:opacity-35">+</button>
        </div>
        <p className="m-0 text-[12px] text-muted">On te proposera ce nombre d&apos;idées chaque semaine, pas plus.</p>
      </section>

      {/* 3. Le site */}
      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-[15px] font-extrabold">Ton site internet <span className="text-[13px] font-semibold text-muted">facultatif</span></span>
        <input className="champ" placeholder="atelierlea.fr" value={site} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          onChange={(e) => setSite(e.target.value)} />
      </label>

      {/* 4. Les données */}
      <p className="insight m-0 flex gap-2 text-[13px]">
        <span aria-hidden>🔒</span>
        <span><b>Tes données restent à toi.</b> Elles servent uniquement à personnaliser tes idées.</span>
      </p>

      {erreur && <p className="insight m-0 !border-plum">{erreur}</p>}

      {/* 5. On y va */}
      <div className="sticky bottom-4 z-20 -mx-5 mt-auto bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        <button className="btn" disabled={!connecte || envoi} onClick={analyser}>
          {envoi ? "On enregistre…" : <>Analyser mon univers <Icone nom="fleche" taille={18} /></>}
        </button>
        {!connecte && <p className="m-0 mt-1.5 text-center text-[12px] text-muted">Connecte d&apos;abord ton compte Instagram.</p>}
      </div>
    </>
  );
}
