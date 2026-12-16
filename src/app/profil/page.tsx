"use client";
// E11-E14 Profil : ce que l'app sait de la marque (et que Gemini utilise pour adapter idées et storyboards).
// Mise en page alignée sur le prototype V1 : fiche identité, promesse, cartes par sujet, rythme en semaine,
// aperçu de la niche. Tout vient de vraies données, rien n'est inventé.
//
// Modifiable : prénom, marque, activité, cible, ton, Instagram, rythme (colonnes ouvertes au front par le GRANT).
// Le nom de famille est rangé dans le compte (auth, user_metadata.nom) : pas de colonne en base pour l'instant.
// L'e-mail est celui du compte, affiché en lecture seule.
// Aussi rangés dans le compte : ses produits (pastilles de « Ton activité ») et les 4 curseurs de « Ton ton ».
// En lecture : univers_marque (territoire, niche, comptes de référence), écrit par le serveur,
// les idées trouvées (table idee), et les vrais chiffres Instagram donnés par la fonction « lire-profil »
// (abonnés, posts, engagement, derniers posts pour l'univers visuel, photos des comptes de référence).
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
import { paletteDe, type Couleur } from "@/lib/palette";

interface Profil {
  prenom: string | null; nom_marque: string | null; activite: string | null; cible: string | null;
  ton: string | null; compte_instagram: string | null; posts_par_semaine: number | null;
}
interface Univers {
  territoire_marque: string | null; niche: string | null; comptes_reference: string[] | null;
}
interface MediaIg { type: "photo" | "video" | "carrousel"; image: string | null; jaime: number | null; commentaires: number | null; legende: string | null; lien: string | null }
interface Instagram {
  compte: { username: string | null; abonnes: number | null; nb_posts: number | null; engagement: number | null; photo_profil: string | null; medias: MediaIg[] } | null;
  references: { username: string; abonnes: number | null; photo_profil: string | null }[];
}
interface IdeeVue { titre: string; nb_vues: number | null; compte_source: string }

// Les 4 curseurs du ton (0 = mot de gauche, 100 = mot de droite)
const CURSEURS: { cle: string; gauche: string; droite: string }[] = [
  { cle: "doux", gauche: "Doux", droite: "Punchy" }, { cle: "sincere", gauche: "Sincère", droite: "Corporate" },
  { cle: "complice", gauche: "Complice", droite: "Distant" }, { cle: "poetique", gauche: "Poétique", droite: "Factuel" },
];
const CURSEURS_DEFAUT: Record<string, number> = { doux: 30, sincere: 20, complice: 25, poetique: 40 };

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
  const [produits, setProduits] = useState<string[]>([]);
  const [curseurs, setCurseurs] = useState<Record<string, number>>(CURSEURS_DEFAUT);
  const [u, setU] = useState<Univers | null>(null);
  const [ig, setIg] = useState<Instagram | null | "erreur">(null);
  const [idees, setIdees] = useState<IdeeVue[]>([]);
  const [photosApp, setPhotosApp] = useState<string[]>([]);
  const [derniereLegende, setDerniereLegende] = useState<string | null>(null);
  const [palette, setPalette] = useState<Couleur[]>([]);
  const [editActivite, setEditActivite] = useState(false);
  const [nouveauProduit, setNouveauProduit] = useState("");
  const [etat, setEtat] = useState<"" | "envoi" | "ok" | string>("");
  const [toast, setToast] = useState<string | null>(null);
  const [suppression, setSuppression] = useState<"" | "confirmer" | "envoi" | string>("");

  useEffect(() => {
    const sb = supabase();
    sb.from("creatrice").select("prenom, nom_marque, activite, cible, ton, compte_instagram, posts_par_semaine")
      .maybeSingle().then(({ data }) => setP((data as Profil | null) ?? {
        prenom: null, nom_marque: null, activite: null, cible: null, ton: null, compte_instagram: null, posts_par_semaine: null,
      }));
    sb.from("univers_marque").select("territoire_marque, niche, comptes_reference").maybeSingle()
      .then(({ data }) => setU(data as Univers | null));
    sb.from("idee").select("titre, nb_vues, compte_source").order("nb_vues", { ascending: false, nullsFirst: false }).limit(12)
      .then(({ data }) => setIdees((data ?? []) as IdeeVue[]));
    sb.from("post").select("description").neq("description", "").order("date_publication", { ascending: false }).limit(1)
      .then(({ data }) => setDerniereLegende(data?.[0]?.description ?? null));
    // Ses propres photos envoyées dans l'app : univers visuel de secours si Instagram ne répond pas
    sb.from("media").select("fichier").eq("type", "photo").order("created_at", { ascending: false }).limit(3)
      .then(async ({ data }) => {
        if (!data?.length) return;
        const { data: liens } = await sb.storage.from("medias").createSignedUrls(data.map((m) => m.fichier), 3600);
        setPhotosApp((liens ?? []).map((l) => l.signedUrl).filter(Boolean) as string[]);
      });
    sb.auth.getUser().then(({ data }) => {
      const m = data.user?.user_metadata ?? {};
      setEmail(data.user?.email ?? null);
      setNom((m.nom as string | undefined) ?? "");
      if (Array.isArray(m.produits)) setProduits(m.produits as string[]);
      if (m.ton_curseurs && typeof m.ton_curseurs === "object") setCurseurs({ ...CURSEURS_DEFAUT, ...(m.ton_curseurs as Record<string, number>) });
    });
    sb.functions.invoke("lire-profil", { body: {} })
      .then(({ data, error }) => setIg(error || !data ? "erreur" : (data as Instagram)))
      .catch(() => setIg("erreur"));
  }, []);

  const compte = ig && ig !== "erreur" ? ig.compte : null;
  const references = ig && ig !== "erreur" ? ig.references : [];
  const photosIg = (compte?.medias ?? []).map((m) => m.image).filter(Boolean).slice(0, 3) as string[];
  const photos = photosIg.length ? photosIg : photosApp;

  // La palette : lue dans les photos (celles d'Instagram passent par notre relais /api/image)
  useEffect(() => {
    if (!photos.length) return;
    const urls = photos.map((x) => (photosIg.length ? `/api/image?u=${encodeURIComponent(x)}` : x));
    paletteDe(urls).then(setPalette).catch(() => setPalette([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.join("|")]);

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
  const comptes = u?.comptes_reference ?? [];
  const initiale = (p.nom_marque ?? p.prenom ?? "·").slice(0, 1).toUpperCase();
  const legende = (compte?.medias.find((m) => m.legende)?.legende ?? derniereLegende ?? "").split(/[.!?\n]/)[0].trim();
  const maxVues = Math.max(1, ...idees.map((i) => i.nb_vues ?? 0));
  const chiffre = (v: number | null | undefined, suffixe = "") => (v == null ? "·" : nombre(v) + suffixe);

  function ajouterProduit() {
    const v = nouveauProduit.trim();
    if (v && !produits.includes(v)) setProduits([...produits, v]);
    setNouveauProduit(""); setEtat("");
  }

  async function enregistrer() {
    setEtat("envoi");
    const sb = supabase();
    const [{ error }, meta] = await Promise.all([
      sb.from("creatrice").update({
        prenom: p!.prenom, nom_marque: p!.nom_marque, activite: p!.activite, cible: p!.cible, ton: p!.ton,
        compte_instagram: p!.compte_instagram, posts_par_semaine: p!.posts_par_semaine,
      }).not("id", "is", null),
      sb.auth.updateUser({ data: { nom: nom.trim() || null, produits, ton_curseurs: curseurs } }),
    ]);
    const err = error?.message ?? meta.error?.message;
    if (err) { setEtat("Impossible d'enregistrer : " + err); return; }
    setEtat("ok"); setEditActivite(false);
    setToast(pct >= 100 ? "Profil complet. Tes prochaines idées en tiennent compte." : `Profil enregistré · ${pct} %. Tes prochaines idées en tiennent compte.`);
  }

  // Supprimer le compte : en deux temps (le bouton, puis la confirmation), car c'est définitif
  async function supprimerCompte() {
    setSuppression("envoi");
    const sb = supabase();
    const { data, error } = await sb.functions.invoke("supprimer-compte", { body: { confirmer: true } });
    if (error || !data?.supprime) { setSuppression("La suppression n'a pas marché. Réessaie dans un instant."); return; }
    await sb.auth.signOut().catch(() => {});
    router.replace("/connexion");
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

      {/* Identité : chiffres Instagram en direct */}
      <section className="relative overflow-hidden rounded-[20px] border border-line bg-paper pb-3">
        <div className="h-24 bg-[linear-gradient(135deg,var(--plum),var(--lagoon))]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photos[0] && <img src={photos[0]} alt="" className="h-full w-full object-cover" />}
        </div>
        {compte?.photo_profil
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={compte.photo_profil} alt="" className="absolute left-4 top-[58px] h-[72px] w-[72px] rounded-full border-4 border-paper object-cover" />
          : <span aria-hidden className="absolute left-4 top-[58px] grid h-[72px] w-[72px] place-items-center rounded-full border-4 border-paper bg-plum font-serif text-4xl italic text-cream">{initiale}</span>}
        <div className="flex min-h-14 flex-col items-start gap-0.5 pl-[100px] pr-4 pt-2">
          <b className="font-titre text-xl font-semibold leading-tight">{p.nom_marque || "Ta marque"}</b>
          <span className="text-[13px] font-bold text-muted">
            {[p.prenom, nom.trim()].filter(Boolean).join(" ") || "Toi"}{insta ? ` · @${insta}` : ""}
          </span>
          <span className={`chip mt-1 ${compte ? "" : "chip-o"}`}>
            {ig === null ? "Lecture d'Instagram…" : compte ? "✓ Instagram connecté" : "Instagram pas lisible"}
          </span>
        </div>
        <div className="mx-4 mt-3 grid grid-cols-3 border-t border-line pt-2.5 text-center">
          {[
            [chiffre(compte?.abonnes), "abonnés"],
            [chiffre(compte?.nb_posts), "posts"],
            [compte?.engagement == null ? "·" : String(compte.engagement).replace(".", ",") + " %", "engagement"],
          ].map(([v, l]) => (
            <span key={l} className="text-[11px] font-bold text-muted"><b className="block font-titre text-lg font-semibold text-plum">{v}</b>{l}</span>
          ))}
        </div>
        {ig === "erreur" || (ig && !compte) ? (
          <p className="m-0 mx-4 mt-2 text-center text-[12px] text-muted">On n&apos;arrive pas à lire ton compte Instagram pour l&apos;instant (il doit être pro ou créateur).</p>
        ) : null}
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

      {/* Marque */}
      <Carte icone="idees" titre="Ta marque">
        <Champ label="Nom de la marque" valeur={p.nom_marque} exemple="Atelier Léa" onChange={(v) => maj({ nom_marque: v })} />
        <Champ label="Ton Instagram" valeur={p.compte_instagram} exemple="@atelierlea" onChange={(v) => maj({ compte_instagram: v })} />
      </Carte>

      {/* Activité */}
      <Carte icone="marque" titre="Ton activité" droite={
        <button className="lien text-[13px]" onClick={() => setEditActivite(!editActivite)}>{editActivite ? "OK" : "Modifier"}</button>}>
        {editActivite
          ? <Champ label="Ce que tu vends" aide="En une phrase" valeur={p.activite} exemple="Bougies coulées à la main, en petites séries" multi onChange={(v) => maj({ activite: v })} />
          : <p className="m-0 text-[15px] leading-snug">{p.activite || <span className="text-muted">Dis en une phrase ce que tu vends.</span>}</p>}
        <div className="flex flex-wrap gap-1.5">
          {produits.map((x) => (
            <span key={x} className="chip chip-o gap-1">{x}
              {editActivite && <button aria-label={`Retirer ${x}`} className="grid h-5 w-5 place-items-center rounded-full" onClick={() => { setProduits(produits.filter((y) => y !== x)); setEtat(""); }}>×</button>}
            </span>
          ))}
          {!produits.length && !editActivite && <span className="text-[13px] text-muted">Ajoute tes produits avec « Modifier ».</span>}
        </div>
        {editActivite && (
          <div className="flex gap-1.5">
            <input className="champ" placeholder="Ex. Bougies, Fondants…" value={nouveauProduit}
              onChange={(e) => setNouveauProduit(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouterProduit(); } }} />
            <button className="btn !w-auto" onClick={ajouterProduit}>Ajouter</button>
          </div>
        )}
      </Carte>

      <Carte icone="coeur" titre="Ta cible">
        <Champ label="Pour qui" aide="Ta cliente type" valeur={p.cible} exemple="Femmes 30-45 ans, déco naturelle" multi onChange={(v) => maj({ cible: v })} />
      </Carte>

      {/* Ton : 4 curseurs + les mots */}
      <Carte icone="bulle" titre="Ton ton">
        {CURSEURS.map((c) => (
          <label key={c.cle} className="grid grid-cols-[74px_minmax(0,1fr)_74px] items-center gap-2 text-xs font-extrabold">
            <span>{c.gauche}</span>
            <input type="range" min={0} max={100} value={curseurs[c.cle] ?? 50} aria-label={`${c.gauche} ou ${c.droite}`}
              className="h-6 w-full cursor-pointer accent-[var(--lagoon)]" onChange={(e) => { setCurseurs({ ...curseurs, [c.cle]: +e.target.value }); setEtat(""); }} />
            <span className="text-right text-muted">{c.droite}</span>
          </label>
        ))}
        <Champ label="En quelques mots" valeur={p.ton} exemple="Doux, sincère, complice" onChange={(v) => maj({ ton: v })} />
        {legende && <p className="m-0 text-[13px] text-muted">Tes textes sont écrits dans ce ton : « {legende.length > 90 ? legende.slice(0, 90) + "…" : legende} »</p>}
      </Carte>

      {/* Univers visuel : ses derniers posts et leurs couleurs */}
      <Carte icone="oeil" titre="Ton univers visuel">
        {photos.length ? (
          <div className="grid grid-cols-3 gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photos.map((x) => <img key={x} src={x} alt="" className="aspect-[4/5] w-full rounded-xl object-cover" />)}
          </div>
        ) : <p className="m-0 text-[13px] text-muted">{ig === null ? "On regarde tes derniers posts…" : "Pas encore de posts à regarder."}</p>}
        {palette.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {palette.map((c) => (
              <span key={c.hex} className="flex items-center gap-1.5 text-xs font-bold"><i className="h-5 w-5 rounded-full border border-line" style={{ background: c.hex }} />{c.nom}</span>
            ))}
          </div>
        )}
        {photos.length > 0 && <p className="m-0 text-[12px] text-muted">Tirées de tes {photosIg.length ? "derniers posts Instagram" : "photos envoyées dans l'app"}.</p>}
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

      {/* Aperçu de la niche, cliquable */}
      <button type="button" onClick={() => router.push(u ? "/ma-niche" : "/niche")} aria-label={u ? "Voir ma niche" : "Analyser ma niche"}
        className="flex w-full flex-col gap-3 rounded-[22px] border border-line bg-soft p-4 text-left">
        <span className="flex items-center justify-between gap-2">
          <span className="eyebrow">Ta niche · aperçu</span>
          {comptes.length > 0 && <span className="chip chip-o">{comptes.length} comptes suivis</span>}
        </span>
        <span className="font-serif text-2xl italic leading-[1.15]">{u?.niche || "Pas encore analysée"}</span>
        <span className="grid grid-cols-2 gap-2">
          <span className="flex flex-col rounded-[14px] bg-paper px-3 py-2.5">
            <b className="font-titre text-[22px] font-bold leading-tight">{idees.length}</b>
            <small className="text-[13px] text-muted">idées trouvées dans ta niche</small>
          </span>
          <span className="flex flex-col rounded-[14px] bg-plum px-3 py-2.5 text-white">
            <b className="font-titre text-[22px] font-bold leading-tight">{idees[0]?.nb_vues ? nombre(idees[0].nb_vues) : "·"}</b>
            <small className="text-[13px] opacity-80">vues pour la meilleure</small>
          </span>
        </span>
        {idees.some((i) => i.nb_vues) && (
          <span className="flex h-11 items-end gap-1" aria-hidden>
            {idees.map((i, k) => (
              <i key={k} className={`flex-1 rounded-t ${k === 0 ? "bg-lagoon" : "bg-lagoon/25"}`} style={{ height: `${Math.max(6, ((i.nb_vues ?? 0) / maxVues) * 100)}%` }} />
            ))}
          </span>
        )}
        {references.length > 0 && (
          <span className="grid grid-cols-4 gap-2">
            {references.map((r) => (
              <span key={r.username} className="flex min-w-0 flex-col items-center gap-1 text-center">
                {r.photo_profil
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={r.photo_profil} alt="" className="aspect-square w-full rounded-xl object-cover" />
                  : <span className="grid aspect-square w-full place-items-center rounded-xl bg-plum font-titre text-xl text-cream">{r.username[0]?.toUpperCase()}</span>}
                <small className="w-full truncate text-[11px] font-bold">@{r.username}</small>
                <small className="text-[10px] text-muted">{r.abonnes != null ? nombre(r.abonnes) : ""}</small>
              </span>
            ))}
          </span>
        )}
        <span className="flex min-h-11 items-center justify-between font-extrabold text-lagoon-d">
          {u ? "Voir ma niche" : "Analyser ma niche"} <Icone nom="fleche" taille={18} />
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

      {/* Supprimer mon compte : définitif, avec confirmation */}
      <section className="flex flex-col gap-2 rounded-[18px] border border-line bg-paper p-3.5">
        {suppression === "" ? (
          <button className="self-center py-2 text-sm font-extrabold text-[#9B2C2C] underline underline-offset-[3px]" onClick={() => setSuppression("confirmer")}>
            Supprimer mon compte
          </button>
        ) : (
          <>
            <b className="font-titre text-[17px] font-semibold">Supprimer ton compte ?</b>
            <p className="m-0 text-sm text-muted">
              Ton profil, tes idées, tes posts, tes photos et tes vidéos seront effacés de Program, pour de bon.
              Tes posts déjà publiés restent sur Instagram.
            </p>
            {suppression !== "confirmer" && suppression !== "envoi" && <p className="m-0 text-sm font-bold text-[#9B2C2C]">{suppression}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-ghost" disabled={suppression === "envoi"} onClick={() => setSuppression("")}>Annuler</button>
              <button className="btn !bg-[#9B2C2C]" disabled={suppression === "envoi"} onClick={supprimerCompte}>
                {suppression === "envoi" ? "Suppression…" : "Oui, supprimer"}
              </button>
            </div>
          </>
        )}
      </section>
    </Ecran>
  );
}

function Carte({ icone, titre, droite, children }: { icone: NomIcone; titre: string; droite?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-[18px] border border-line bg-paper p-3.5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-soft text-lagoon"><Icone nom={icone} taille={18} /></span>
        <b className="flex-1 font-titre text-[17px] font-semibold">{titre}</b>
        {droite}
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
