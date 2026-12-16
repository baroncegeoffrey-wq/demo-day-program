"use client";
// E11-E14 Profil : ce que l'app sait de la marque (et que Gemini utilise pour adapter idées et storyboards).
// Modifiable : prénom, marque, activité, cible, ton, Instagram, rythme (colonnes ouvertes au front par le GRANT).
// En lecture : les comptes de référence de la veille (écrits par le serveur).

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";

interface Profil {
  prenom: string | null; nom_marque: string | null; activite: string | null; cible: string | null;
  ton: string | null; compte_instagram: string | null; posts_par_semaine: number | null;
}

const CHAMPS: { cle: keyof Profil; label: string; aide: string; exemple: string }[] = [
  { cle: "nom_marque", label: "Ta marque", aide: "", exemple: "Atelier Léa" },
  { cle: "activite", label: "Ce que tu vends", aide: "En une phrase", exemple: "Céramiques faites main" },
  { cle: "cible", label: "Pour qui", aide: "Ta cliente type", exemple: "Femmes 30-45 ans, déco naturelle" },
  { cle: "ton", label: "Ton ton", aide: "Comment tu parles", exemple: "Chaleureux, un peu d'humour" },
  { cle: "compte_instagram", label: "Ton Instagram", aide: "", exemple: "@atelierlea" },
];

export default function PageProfil() {
  return <Protege>{() => <ProfilEcran />}</Protege>;
}

function ProfilEcran() {
  const router = useRouter();
  const [p, setP] = useState<Profil | null>(null);
  const [comptes, setComptes] = useState<string[]>([]);
  const [etat, setEtat] = useState<"" | "envoi" | "ok" | string>("");

  useEffect(() => {
    const sb = supabase();
    sb.from("creatrice").select("prenom, nom_marque, activite, cible, ton, compte_instagram, posts_par_semaine")
      .maybeSingle().then(({ data }) => setP(data as Profil | null));
    sb.from("univers_marque").select("comptes_reference").maybeSingle()
      .then(({ data }) => setComptes((data?.comptes_reference ?? []) as string[]));
  }, []);

  async function enregistrer() {
    if (!p) return;
    setEtat("envoi");
    const { error } = await supabase().from("creatrice").update({
      prenom: p.prenom, nom_marque: p.nom_marque, activite: p.activite, cible: p.cible, ton: p.ton,
      compte_instagram: p.compte_instagram, posts_par_semaine: p.posts_par_semaine,
    }).not("id", "is", null);
    setEtat(error ? "Impossible d'enregistrer : " + error.message : "ok");
  }

  async function deconnexion() {
    await supabase().auth.signOut();
    router.replace("/connexion");
  }

  if (!p) return <Ecran><Chargement /></Ecran>;

  const complets = CHAMPS.filter((c) => p[c.cle]).length + (p.posts_par_semaine ? 1 : 0);
  const total = CHAMPS.length + 1;

  return (
    <Ecran>
      <div>
        <p className="eyebrow">Ton profil · {complets} sur {total} complété{complets > 1 ? "s" : ""}</p>
        <h1 className="mt-1 text-[28px] leading-tight">{p.prenom ?? "Toi"}, <em>ta marque</em></h1>
        <p className="mt-1 text-sm text-muted">Tu le fais une fois : chaque idée et chaque storyboard s&apos;adaptent à ces réponses.</p>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-line"><i className="block h-full rounded-full bg-lagoon" style={{ width: `${(complets / total) * 100}%` }} /></div>

      {CHAMPS.map((c) => (
        <label key={c.cle} className="flex flex-col gap-1.5">
          <span className="flex justify-between text-[15px] font-extrabold">{c.label} {c.aide && <span className="text-[13px] font-semibold text-muted">{c.aide}</span>}</span>
          <input className="champ" placeholder={c.exemple} value={(p[c.cle] as string | null) ?? ""}
            onChange={(e) => { setP({ ...p, [c.cle]: e.target.value || null }); setEtat(""); }} />
        </label>
      ))}

      <div className="flex flex-col gap-1.5">
        <span className="flex justify-between text-[15px] font-extrabold">Ton rythme <span className="text-[13px] font-semibold text-muted">posts par semaine</span></span>
        <div className="grid grid-cols-[52px_1fr_52px] items-center gap-2">
          <button className="btn btn-ghost !p-0" aria-label="Moins" onClick={() => { setP({ ...p, posts_par_semaine: Math.max(1, (p.posts_par_semaine ?? 3) - 1) }); setEtat(""); }}>−</button>
          <span className="card text-center font-titre text-2xl !py-2.5">{p.posts_par_semaine ?? 3}</span>
          <button className="btn btn-ghost !p-0" aria-label="Plus" onClick={() => { setP({ ...p, posts_par_semaine: Math.min(7, (p.posts_par_semaine ?? 3) + 1) }); setEtat(""); }}>+</button>
        </div>
        <p className="m-0 text-xs text-muted">On te proposera deux fois plus d&apos;idées que de posts, pour que tu choisisses.</p>
      </div>

      <section className="card flex flex-col gap-2">
        <span className="eyebrow !text-lagoon">✦ Ta veille</span>
        <p className="m-0 text-sm text-muted">Les comptes de ta niche qu&apos;on regarde chaque lundi pour trouver ce qui marche.</p>
        <div className="flex flex-wrap gap-1.5">
          {comptes.length ? comptes.map((c) => <span key={c} className="chip">@{c.replace(/^@/, "")}</span>)
            : <span className="text-sm text-muted">Aucun compte pour l&apos;instant.</span>}
        </div>
        <button className="lien self-start text-sm" onClick={() => router.push("/niche")}>✦ Refaire l&apos;analyse de ma niche</button>
      </section>

      {etat && etat !== "envoi" && etat !== "ok" && <p className="insight m-0 !border-plum">{etat}</p>}

      <div className="sticky bottom-24 z-20 -mx-5 mt-auto flex flex-col gap-1 bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-2 pt-5">
        <button className="btn" disabled={etat === "envoi"} onClick={enregistrer}>
          {etat === "envoi" ? "Un instant…" : etat === "ok" ? <>Enregistré <Icone nom="coche" taille={18} /></> : "Enregistrer"}
        </button>
        <button className="lien self-center py-2 text-sm" onClick={deconnexion}>Me déconnecter</button>
      </div>
    </Ecran>
  );
}
