"use client";
// E11-E14 Profil : ce que l'app sait de la marque (et que Gemini utilise pour adapter idées et storyboards).
// Mise en page alignée sur le prototype V1 : fiche identité, promesse, cartes par sujet, rythme en semaine,
// aperçu de la niche. Tout vient de vraies données, rien n'est inventé.
//
// Modifiable : prénom, marque, activité, cible, ton, Instagram, rythme (colonnes ouvertes au front par le GRANT).
// Le nom de famille est rangé dans le compte (auth, user_metadata.nom) : pas de colonne en base pour l'instant.
// L'e-mail est celui du compte, affiché en lecture seule.
// En lecture : univers_marque (territoire, niche, abonnés, comptes de référence), écrit par le serveur.
//
// Exemple avec Léa : « Atelier Léa · Léa Martin · @atelier.lea », sa promesse « Artisanat sensible »,
// 3 posts par semaine (lundi, mercredi, vendredi), niche « Bougies artisanales ».

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Barre } from "@/components/ui/Ecran";
import { Icone, type NomIcone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { nombre } from "@/lib/format";

interface Profil {
  prenom: string | null; nom_marque: string | null; activite: string | null; cible: string | null;
  ton: string | null; compte_instagram: string | null; posts_par_semaine: number | null;
}
interface Univers {
  territoire_marque: string | null; niche: string | null; nb_abonnes: number | null; comptes_reference: string[] | null;
}

// Les jours où tombent les posts selon le rythme (même répartition que le prototype)
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const REPARTITION: Record<number, number[]> = {
  1: [1], 2: [1, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6],
};

// Ce qui compte pour « Profil complété à x % »
const A_REMPLIR: { cle: keyof Profil | "nom"; label: string }[] = [
  { cle: "prenom", label: "ton prénom" }, { cle: "nom", label: "ton nom" }, { cle: "nom_marque", label: "ta marque" },
  { cle: "activite", label: "ce que tu vends" }, { cle: "cible", label: "ta cliente type" }, { cle: "ton", label: "ton ton" },
  { cle: "compte_instagram", label: "ton Instagram" }, { cle: "posts_par_semaine", label: "ton rythme" },
];

export default function PageProfil() {
  return <Protege>{() => <ProfilEcran />}</Protege>;
}

function ProfilEcran() {
  const router = useRouter();
  const [p, setP] = useState<Profil | null>(null);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [u, setU] = useState<Univers | null>(null);
  const [nbPosts, setNbPosts] = useState<number | null>(null);
  const [etat, setEtat] = useState<"" | "envoi" | "ok" | string>("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.from("creatrice").select("prenom, nom_marque, activite, cible, ton, compte_instagram, posts_par_semaine")
      .maybeSingle().then(({ data }) => setP((data as Profil | null) ?? {
        prenom: null, nom_marque: null, activite: null, cible: null, ton: null, compte_instagram: null, posts_par_semaine: null,
      }));
    sb.from("univers_marque").select("territoire_marque, niche, nb_abonnes, comptes_reference").maybeSingle()
      .then(({ data }) => setU(data as Univers | null));
    sb.from("post").select("id", { count: "exact", head: true }).then(({ count }) => setNbPosts(count ?? 0));
    sb.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? null);
      setNom((data.user?.user_metadata?.nom as string | undefined) ?? "");
    });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!p) return <Ecran entete={false}><Chargement /></Ecran>;

  const maj = (champ: Partial<Profil>) => { setP({ ...p, ...champ }); setEtat(""); };
  const manquants = A_REMPLIR.filter((c) => (c.cle === "nom" ? !nom.trim() : !p[c.cle]));
  const pct = Math.round(((A_REMPLIR.length - manquants.length) / A_REMPLIR.length) * 100);
  const rythme = p.posts_par_semaine ?? 3;
  const jours = REPARTITION[rythme] ?? [];
  const insta = p.compte_instagram?.replace(/^@/, "");
  const connecte = !!u;
  const comptes = u?.comptes_reference ?? [];
  const initiale = (p.nom_marque ?? p.prenom ?? "·").slice(0, 1).toUpperCase();

  async function enregistrer() {
    setEtat("envoi");
    const sb = supabase();
    const [{ error }, meta] = await Promise.all([
      sb.from("creatrice").update({
        prenom: p!.prenom, nom_marque: p!.nom_marque, activite: p!.activite, cible: p!.cible, ton: p!.ton,
        compte_instagram: p!.compte_instagram, posts_par_semaine: p!.posts_par_semaine,
      }).not("id", "is", null),
      sb.auth.updateUser({ data: { nom: nom.trim() || null } }),
    ]);
    const err = error?.message ?? meta.error?.message;
    if (err) { setEtat("Impossible d'enregistrer : " + err); return; }
    setEtat("ok");
    setToast(pct >= 100 ? "Profil complet. Tes prochaines idées en tiennent compte." : `Profil enregistré · ${pct} %. Tes prochaines idées en tiennent compte.`);
  }

  async function deconnexion() {
    await supabase().auth.signOut();
    router.replace("/connexion");
  }

  return (
    <Ecran entete={false}>
      <Barre retour="/accueil" titre="Profil" />

      {/* Avancement */}
      <section className="flex flex-col gap-2 rounded-2xl bg-soft p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <b className="font-titre text-[15px] font-semibold">Profil complété à {pct} %</b>
          <span className="text-[11px] font-extrabold text-lagoon">des idées plus justes</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-line"><i className="block h-full rounded-full bg-lagoon transition-[width]" style={{ width: `${pct}%` }} /></div>
        <p className="m-0 text-[13px] text-muted">
          {manquants.length ? <>Il manque : {manquants.map((m) => m.label).join(", ")}.</> : "Tout est rempli, bravo."}
        </p>
      </section>

      {/* Identité */}
      <section className="relative overflow-hidden rounded-[20px] border border-line bg-paper pb-3">
        <div className="h-24 bg-[linear-gradient(135deg,var(--plum),var(--lagoon))]" />
        <span aria-hidden className="absolute left-4 top-[58px] grid h-[72px] w-[72px] place-items-center rounded-full border-4 border-paper bg-plum font-serif text-4xl italic text-cream">{initiale}</span>
        <div className="flex min-h-14 flex-col items-start gap-0.5 pl-[100px] pr-4 pt-2">
          <b className="font-titre text-xl font-semibold leading-tight">{p.nom_marque || "Ta marque"}</b>
          <span className="text-[13px] font-bold text-muted">
            {[p.prenom, nom.trim()].filter(Boolean).join(" ") || "Toi"}{insta ? ` · @${insta}` : ""}
          </span>
          <span className={`chip mt-1 ${connecte ? "" : "chip-o"}`}>{connecte ? "✓ Instagram connecté" : "Instagram pas encore analysé"}</span>
        </div>
        <div className="mx-4 mt-3 grid grid-cols-3 border-t border-line pt-2.5 text-center">
          {[
            [u?.nb_abonnes != null ? nombre(u.nb_abonnes) : "·", "abonnés"],
            [nbPosts != null ? String(nbPosts) : "·", "posts dans l'app"],
            [String(comptes.length), "comptes suivis"],
          ].map(([v, l]) => (
            <span key={l} className="text-[11px] font-bold text-muted"><b className="block font-titre text-lg font-semibold text-plum">{v}</b>{l}</span>
          ))}
        </div>
      </section>

      {/* Promesse (territoire de marque, écrit par l'analyse) */}
      <section className="flex flex-col gap-2.5 rounded-[20px] bg-plum p-4 text-cream">
        <small className="text-[11px] font-extrabold uppercase tracking-[.06em] opacity-75">Ta promesse</small>
        {u?.territoire_marque
          ? <p className="m-0 font-serif text-[28px] italic leading-[1.1]">{u.territoire_marque}</p>
          : <p className="m-0 font-serif text-2xl italic leading-[1.15]">Elle apparaît dès qu&apos;on a analysé ta niche.</p>}
        {u?.niche && <div className="flex flex-wrap gap-1.5"><span className="chip !bg-cream/15 !text-cream">{u.niche}</span></div>}
      </section>

      {/* Toi */}
      <Carte icone="accueil" titre="Toi">
        <div className="grid grid-cols-2 gap-2">
          <Champ label="Prénom" valeur={p.prenom} exemple="Léa" onChange={(v) => maj({ prenom: v })} />
          <Champ label="Nom" valeur={nom} exemple="Martin" onChange={(v) => { setNom(v ?? ""); setEtat(""); }} />
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-[13px] font-extrabold">E-mail <span className="font-semibold text-muted">celui de ton compte</span></span>
          <input className="champ !bg-cream text-muted" value={email ?? ""} readOnly aria-readonly />
        </label>
      </Carte>

      {/* Marque et activité */}
      <Carte icone="idees" titre="Ta marque">
        <Champ label="Nom de la marque" valeur={p.nom_marque} exemple="Atelier Léa" onChange={(v) => maj({ nom_marque: v })} />
        <Champ label="Ce que tu vends" aide="En une phrase" valeur={p.activite} exemple="Bougies coulées à la main" multi onChange={(v) => maj({ activite: v })} />
        <Champ label="Ton Instagram" valeur={p.compte_instagram} exemple="@atelierlea" onChange={(v) => maj({ compte_instagram: v })} />
      </Carte>

      <Carte icone="coeur" titre="Ta cible">
        <Champ label="Pour qui" aide="Ta cliente type" valeur={p.cible} exemple="Femmes 30-45 ans, déco naturelle" multi onChange={(v) => maj({ cible: v })} />
      </Carte>

      <Carte icone="todo" titre="Ton ton">
        <Champ label="Comment tu parles" valeur={p.ton} exemple="Doux, sincère, complice" onChange={(v) => maj({ ton: v })} />
        <p className="m-0 text-[13px] text-muted">Tes textes de posts sont écrits dans ce ton.</p>
      </Carte>

      {/* Rythme */}
      <Carte icone="calendrier" titre="Ton rythme">
        <div className="grid grid-cols-[52px_1fr_52px] items-center gap-2.5">
          <button className="h-[52px] rounded-[14px] border-[1.5px] border-lagoon bg-paper font-titre text-[26px] text-lagoon disabled:border-line disabled:text-line"
            aria-label="Un post de moins" disabled={rythme <= 1} onClick={() => maj({ posts_par_semaine: Math.max(1, rythme - 1) })}>−</button>
          <div className="flex min-h-[52px] items-baseline justify-center gap-2 rounded-[14px] border border-line bg-paper px-2.5 pt-2.5">
            <b className="font-titre text-3xl font-semibold leading-none">{rythme}</b>
            <span className="text-sm font-bold text-muted">post{rythme > 1 ? "s" : ""} par semaine</span>
          </div>
          <button className="h-[52px] rounded-[14px] border-[1.5px] border-lagoon bg-paper font-titre text-[26px] text-lagoon disabled:border-line disabled:text-line"
            aria-label="Un post de plus" disabled={rythme >= 7} onClick={() => maj({ posts_par_semaine: Math.min(7, rythme + 1) })}>+</button>
        </div>
        <div className="grid grid-cols-7 gap-1" aria-label={`Exemple de semaine : ${jours.map((j) => JOURS[j]).join(", ")}`}>
          {JOURS.map((j, i) => {
            const on = jours.includes(i);
            return (
              <span key={j} className={`flex flex-col items-center gap-0.5 text-[10px] font-extrabold ${on ? "text-lagoon" : "text-muted"}`}>
                <i className={`h-[26px] w-full rounded-lg ${on ? "bg-lagoon" : "border-[1.5px] border-dashed border-line"}`} />{j}
              </span>
            );
          })}
        </div>
        <p className="m-0 text-xs text-muted">On te proposera deux fois plus d&apos;idées que de posts, pour que tu choisisses.</p>
      </Carte>

      {/* Niche */}
      <button type="button" onClick={() => router.push("/niche")}
        className="flex w-full flex-col gap-3 rounded-[22px] border border-line bg-soft p-4 text-left">
        <span className="flex items-center justify-between gap-2">
          <span className="eyebrow">Ta niche · ta veille</span>
          {comptes.length > 0 && <span className="chip chip-o">{comptes.length} comptes</span>}
        </span>
        <span className="font-serif text-2xl italic leading-[1.15]">{u?.niche || "Pas encore analysée"}</span>
        <span className="text-sm text-muted">Les comptes qu&apos;on regarde chaque lundi pour trouver ce qui marche.</span>
        {comptes.length > 0 && (
          <span className="flex flex-wrap gap-1.5">{comptes.map((c) => <span key={c} className="chip !bg-paper">@{c.replace(/^@/, "")}</span>)}</span>
        )}
        <span className="flex min-h-11 items-center justify-between font-extrabold text-lagoon-d">
          {u ? "Voir l'analyse de ma niche" : "Analyser ma niche"} <Icone nom="fleche" taille={18} />
        </span>
      </button>

      {etat && etat !== "envoi" && etat !== "ok" && <p className="insight m-0 !border-plum">{etat}</p>}

      {toast && (
        <div role="status" className="apparait fixed inset-x-0 top-4 z-40 mx-auto flex w-[calc(100%-28px)] max-w-[400px] items-start gap-2.5 rounded-2xl bg-soft px-3.5 py-3 text-sm shadow-[0_14px_28px_-14px_rgba(43,27,61,.5)]">
          <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-lagoon text-white"><Icone nom="coche" taille={14} /></span>
          <span>{toast}</span>
        </div>
      )}

      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        <button className="btn" disabled={etat === "envoi"} onClick={enregistrer}>
          {etat === "envoi" ? "Un instant…" : etat === "ok" ? <>Enregistré <Icone nom="coche" taille={18} /></> : "Enregistrer"}
        </button>
        <button className="lien self-center py-2 text-sm" onClick={deconnexion}>Me déconnecter</button>
      </div>
    </Ecran>
  );
}

function Carte({ icone, titre, children }: { icone: NomIcone; titre: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-[18px] border border-line bg-paper p-3.5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-soft text-lagoon"><Icone nom={icone} taille={18} /></span>
        <b className="flex-1 font-titre text-[17px] font-semibold">{titre}</b>
      </div>
      {children}
    </section>
  );
}

function Champ({ label, aide, valeur, exemple, multi, onChange }: {
  label: string; aide?: string; valeur: string | null; exemple: string; multi?: boolean; onChange: (v: string | null) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-[13px] font-extrabold">{label} {aide && <span className="font-semibold text-muted">{aide}</span>}</span>
      {multi
        ? <textarea className="champ !min-h-[76px] resize-none py-3 leading-snug" rows={2} placeholder={exemple} value={valeur ?? ""}
            onChange={(e) => onChange(e.target.value || null)} />
        : <input className="champ" placeholder={exemple} value={valeur ?? ""} onChange={(e) => onChange(e.target.value || null)} />}
    </label>
  );
}
