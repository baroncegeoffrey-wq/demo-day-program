"use client";
// E7-E8 Calendrier (design du prototype V1) : la semaine de Léa.
//
//   Ta semaine se remplit : 2 / 3 jours        ← son rythme (creatrice.posts_par_semaine)
//   [lun 14] [mar 15] [mer 16] ...             ← un point par post, plein s'il est prêt
//   Jeudi 17 : 18:00 « La nouvelle collection » Programmé
//   À planifier : les idées gardées sans jour  ← « Choisir un jour »

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import { supabase, type Idee } from "@/lib/supabase";
import { titreIdee } from "@/lib/aides";

export default function PageCalendrier() {
  return <Protege>{() => <Calendrier />}</Protege>;
}

interface PostSemaine {
  id: string; idee_id: string; date_publication: string; statut: "brouillon" | "programme" | "publie";
  idee: { titre: string; format: string; storyboard: string | null; composition_image: string | null } | null;
}
interface Element { cle: string; jour: string; heure: string | null; titre: string; format: string; etat: "publie" | "programme" | "en_attente" | "brouillon" | "a_filmer"; lien: string }

const STATUT: Record<Element["etat"], { label: string; classe: string }> = {
  publie: { label: "Publié", classe: "bg-plum text-cream" },
  programme: { label: "Programmé", classe: "bg-lagoon text-white" },
  // L'heure est passée mais Instagram ne l'a pas encore confirmé (Make passe toutes les 15 min)
  en_attente: { label: "Part dans quelques minutes", classe: "border border-lagoon bg-paper text-lagoon" },
  brouillon: { label: "En cours", classe: "bg-soft text-lagoon" },
  a_filmer: { label: "À filmer", classe: "border border-line bg-paper text-plum" },
};

// AAAA-MM-JJ en heure locale
function cleJour(d: Date): string {
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function lundi(d: Date): Date {
  const l = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return l;
}

function Calendrier() {
  const [debut, setDebut] = useState(() => lundi(new Date()));
  const [posts, setPosts] = useState<PostSemaine[] | null>(null);
  const [idees, setIdees] = useState<Idee[]>([]);
  const [rythme, setRythme] = useState(3);
  const [jour, setJour] = useState(() => cleJour(new Date()));
  const [aPlacer, setAPlacer] = useState<Idee | null>(null);
  const [maintenant, setMaintenant] = useState(0); // l'heure du dernier chargement

  const jours = useMemo(() => Array.from({ length: 7 }, (_, k) => {
    const d = new Date(debut); d.setDate(d.getDate() + k); return d;
  }), [debut]);

  const charger = useCallback(async () => {
    const sb = supabase();
    const fin = new Date(debut); fin.setDate(fin.getDate() + 7);
    const [{ data: p }, { data: i }, { data: c }, { data: tous }] = await Promise.all([
      sb.from("post").select("id, idee_id, date_publication, statut, idee(titre, format, storyboard, composition_image)")
        .gte("date_publication", debut.toISOString()).lt("date_publication", fin.toISOString()).order("date_publication"),
      sb.from("idee").select("*").eq("statut", "gardee"),
      sb.from("creatrice").select("posts_par_semaine").maybeSingle(),
      sb.from("post").select("idee_id"),
    ]);
    const avecPost = new Set((tous ?? []).map((x) => x.idee_id));
    setPosts((p ?? []) as unknown as PostSemaine[]);
    setIdees(((i ?? []) as Idee[]).filter((x) => !avecPost.has(x.id)));
    setRythme(c?.posts_par_semaine ?? 3);
    setMaintenant(Date.now());
  }, [debut]);

  useEffect(() => { const t = setTimeout(charger, 0); return () => clearTimeout(t); }, [charger]);

  // Tout ce qui tombe dans la semaine : les posts, et les idées gardées qui ont un jour mais pas encore de post
  const elements: Element[] = useMemo(() => {
    const e: Element[] = (posts ?? []).map((p) => {
      const d = new Date(p.date_publication);
      const enAttente = p.statut === "programme" && d.getTime() <= maintenant;
      return {
        cle: p.id, jour: cleJour(d), heure: d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
        titre: p.idee ? titreIdee(p.idee) : "Post", format: p.idee?.format ?? "reel", etat: enAttente ? "en_attente" : p.statut, lien: `/posts/${p.id}`,
      };
    });
    for (const i of idees) {
      if (i.jour_prevu && i.jour_prevu >= cleJour(new Date(maintenant)) && jours.some((d) => cleJour(d) === i.jour_prevu)) {
        e.push({ cle: i.id, jour: i.jour_prevu, heure: null, titre: titreIdee(i), format: i.format, etat: "a_filmer", lien: `/idees/${i.id}` });
      }
    }
    return e;
  }, [posts, idees, jours, maintenant]);

  const joursRemplis = new Set(elements.map((e) => e.jour)).size;
  const duJour = elements.filter((e) => e.jour === jour);
  const aujourdhui = cleJour(new Date());
  // Sans jour, ou avec un jour déjà passé sans avoir été filmée : elle revient ici pour être replacée
  const sansJour = idees.filter((i) => !i.jour_prevu || i.jour_prevu < aujourdhui);

  async function placer(idee: Idee, j: string) {
    await supabase().from("idee").update({ jour_prevu: j }).eq("id", idee.id);
    setAPlacer(null);
    setJour(j);
    charger();
  }

  function semaine(dec: number) {
    const d = new Date(debut); d.setDate(d.getDate() + dec * 7);
    setDebut(d); setJour(cleJour(d)); setPosts(null);
  }

  return (
    <Ecran>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Semaine du {debut.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 text-[28px] leading-tight">Ta <em>semaine</em></h1>
        </div>
        <div className="flex gap-1.5">
          <button onClick={() => semaine(-1)} aria-label="Semaine précédente" className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper"><Icone nom="gauche" taille={18} /></button>
          <button onClick={() => semaine(1)} aria-label="Semaine suivante" className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper"><Icone nom="droite" taille={18} /></button>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs font-extrabold text-muted">
        <span>Ta semaine se remplit</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
          <i className="block h-full rounded-full bg-lagoon transition-all" style={{ width: `${Math.min(100, (joursRemplis / rythme) * 100)}%` }} />
        </span>
        <span className="text-lagoon">{joursRemplis} / {rythme} jours</span>
      </div>

      {/* Les 7 jours */}
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {jours.map((d) => {
          const c = cleJour(d);
          const ici = elements.filter((e) => e.jour === c);
          const choisi = c === jour;
          return (
            <button key={c} onClick={() => setJour(c)} aria-pressed={choisi}
              className={`flex min-h-20 w-[58px] flex-none flex-col items-center justify-center gap-1 rounded-2xl border transition ${choisi ? "-translate-y-0.5 border-plum bg-plum text-cream" : c === aujourdhui ? "border-lagoon bg-paper" : "border-line bg-paper"}`}>
              <small className={`text-[11px] font-extrabold ${choisi ? "text-cream/70" : "text-muted"}`}>{d.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</small>
              <b className="font-titre text-[22px] leading-none">{d.getDate()}</b>
              <span className="flex h-1.5 gap-0.5">
                {ici.slice(0, 3).map((e) => (
                  <i key={e.cle} className={`h-1.5 w-1.5 rounded-full ${choisi ? "bg-cream" : e.etat === "a_filmer" ? "bg-line" : "bg-lagoon"}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {posts === null ? <Chargement /> : (
        <section className="apparait flex flex-col gap-3" key={jour}>
          <h2 className="text-xl first-letter:uppercase">
            {new Date(`${jour}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
          </h2>
          {duJour.length === 0 && (
            <p className="m-0 rounded-2xl border-[1.5px] border-dashed border-line p-4 text-center text-sm font-bold text-muted">
              Rien ce jour-là.{sansJour.length > 0 && jour >= aujourdhui && <> Place une idée gardée ci-dessous.</>}
            </p>
          )}
          {duJour.map((e) => (
            <Link key={e.cle} href={e.lien} className="grid grid-cols-[46px_minmax(0,1fr)] gap-2.5">
              <span className="pt-3 font-titre text-[15px] font-semibold">{e.heure ?? "·"}</span>
              <span className="card flex items-center gap-3 !p-2.5 transition-colors hover:border-lagoon">
                <span className={`grid h-14 w-11 flex-none place-items-center rounded-xl ${e.format === "reel" ? "bg-plum text-cream" : "bg-soft text-lagoon"}`}>
                  <Icone nom="camera" taille={18} />
                </span>
                <span className="flex flex-1 flex-col items-start gap-1.5">
                  <b className="font-titre text-[15px] leading-tight">{e.titre}</b>
                  <span className={`chip !text-[11px] ${STATUT[e.etat].classe}`}>{e.etat === "a_filmer" && e.format !== "reel" ? "À photographier" : STATUT[e.etat].label}</span>
                </span>
                <Icone nom="droite" taille={16} />
              </span>
            </Link>
          ))}
        </section>
      )}

      {sansJour.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="eyebrow">À planifier</p>
          {sansJour.map((i) => (
            <div key={i.id} className="card flex items-center gap-3 !p-3">
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-titre text-[15px] font-semibold leading-tight">{titreIdee(i)}</span>
                {i.jour_prevu && <small className="text-xs font-bold text-muted">Prévue le {new Date(`${i.jour_prevu}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}, pas encore filmée</small>}
              </span>
              <button onClick={() => setAPlacer(i)} className="btn btn-ghost !min-h-11 !w-auto !text-sm">Choisir un jour</button>
            </div>
          ))}
        </section>
      )}

      <Feuille ouverte={aPlacer !== null} onFermer={() => setAPlacer(null)} titre="Quel jour ?">
        <p className="m-0 text-sm text-muted">{aPlacer && titreIdee(aPlacer)}</p>
        <div className="grid grid-cols-4 gap-2">
          {jours.map((d) => {
            const c = cleJour(d);
            const passe = c < aujourdhui;
            return (
              <button key={c} disabled={passe} onClick={() => aPlacer && placer(aPlacer, c)}
                className="flex min-h-16 flex-col items-center justify-center rounded-2xl border border-line bg-paper disabled:opacity-40">
                <small className="text-[11px] font-extrabold text-muted">{d.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</small>
                <b className="font-titre text-xl">{d.getDate()}</b>
              </button>
            );
          })}
        </div>
      </Feuille>
    </Ecran>
  );
}
