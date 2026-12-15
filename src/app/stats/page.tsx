"use client";
// E9-E10 Stats : ce qui a marché. Les posts publiés, leurs vues, j'aime et commentaires (table statistique,
// relevée chaque jour par Make via la fonction relever-stats, ou tout de suite avec « Mettre à jour »).
// Le meilleur post en premier, avec l'évolution de ses vues.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Protege, Chargement } from "@/components/Protege";
import { Ecran, Vide } from "@/components/ui/Ecran";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { nombre } from "@/lib/format";
import { titreIdee } from "@/lib/aides";

export default function PageStats() {
  return <Protege>{() => <Stats />}</Protege>;
}

interface Releve { date_releve: string; vues: number; jaime: number; commentaires: number }
interface PostPublie {
  id: string; date_publication: string; instagram_url: string | null;
  idee: { titre: string; format: string; storyboard: string | null; composition_image: string | null } | null;
  statistique: Releve[];
}

function Stats() {
  const [posts, setPosts] = useState<PostPublie[] | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [maj, setMaj] = useState<"" | "en_cours" | "ok" | string>("");

  const charger = useCallback(async () => {
    const { data } = await supabase().from("post")
      .select("id, date_publication, instagram_url, idee(titre, format, storyboard, composition_image), statistique(date_releve, vues, jaime, commentaires)")
      .eq("statut", "publie").order("date_publication", { ascending: false });
    const p = ((data ?? []) as unknown as PostPublie[]).map((x) => ({
      ...x, statistique: [...(x.statistique ?? [])].sort((a, b) => a.date_releve.localeCompare(b.date_releve)),
    }));
    // Le meilleur post (le plus de vues au dernier relevé) en premier
    p.sort((a, b) => (dernier(b)?.vues ?? 0) - (dernier(a)?.vues ?? 0));
    setPosts(p);
    setOuvert((o) => o ?? p[0]?.id ?? null);
  }, []);

  useEffect(() => { const t = setTimeout(charger, 0); return () => clearTimeout(t); }, [charger]);

  // Demande à Instagram les chiffres du jour, puis relit la table
  async function mettreAJour() {
    setMaj("en_cours");
    const { data, error } = await supabase().functions.invoke("relever-stats", { body: {} });
    if (error) { setMaj("Instagram n'a pas répondu, réessaie dans un instant."); return; }
    const releves = (data?.releves ?? []) as { ok: boolean }[];
    const perdus = releves.filter((r) => !r.ok).length;
    if (releves.length && perdus === releves.length) setMaj("Instagram ne retrouve pas ces posts : vérifie qu'ils sont bien en ligne.");
    else if (data?.attention) setMaj("J'aime et commentaires à jour. Les vues ne sont pas encore lisibles.");
    else setMaj(perdus ? `Chiffres à jour, sauf ${perdus} post${perdus > 1 ? "s" : ""} introuvable${perdus > 1 ? "s" : ""} sur Instagram.` : "ok");
    await charger();
  }

  if (posts === null) return <Ecran><Chargement /></Ecran>;

  const total = posts.reduce((s, p) => ({
    vues: s.vues + (dernier(p)?.vues ?? 0), jaime: s.jaime + (dernier(p)?.jaime ?? 0), commentaires: s.commentaires + (dernier(p)?.commentaires ?? 0),
  }), { vues: 0, jaime: 0, commentaires: 0 });

  return (
    <Ecran>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Tes posts publiés</p>
          <h1 className="mt-1 text-[28px] leading-tight">Ce qui <em>a marché</em></h1>
        </div>
        {posts.length > 0 && (
          <button onClick={mettreAJour} disabled={maj === "en_cours"} className="btn btn-ghost !min-h-11 !w-auto flex-none !text-sm">
            {maj === "en_cours" ? "Lecture…" : "Mettre à jour"}
          </button>
        )}
      </div>
      {maj && maj !== "en_cours" && (
        <p className="m-0 text-sm font-bold text-muted" role="status">{maj === "ok" ? "Chiffres à jour." : maj}</p>
      )}

      {posts.length === 0 ? (
        <Vide titre={<>Ton premier <em>bilan</em></>} texte="Ton premier bilan arrive après ton premier post."
          action={<Link href="/idees" className="btn mt-2 max-w-64">Voir mes idées <Icone nom="fleche" taille={18} /></Link>} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Vues", total.vues], ["J'aime", total.jaime], ["Commentaires", total.commentaires]].map(([l, v]) => (
              <div key={l} className="card !px-1.5 !py-3">
                <b className="block font-titre text-2xl">{nombre(v as number)}</b>
                <small className="text-xs font-bold text-muted">{l}</small>
              </div>
            ))}
          </div>

          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {posts.map((p, rang) => {
              const d = dernier(p);
              const ouvre = ouvert === p.id;
              return (
                <li key={p.id} className="card flex flex-col gap-3">
                  <button onClick={() => setOuvert(ouvre ? null : p.id)} className="flex items-center gap-3 text-left" aria-expanded={ouvre}>
                    <span className={`grid h-12 w-12 flex-none place-items-center rounded-xl font-serif text-2xl italic ${rang === 0 ? "bg-lagoon text-white" : "bg-soft text-lagoon"}`}>{rang + 1}</span>
                    <span className="flex-1">
                      <b className="block font-titre leading-tight">{p.idee ? titreIdee(p.idee) : "Post"}</b>
                      <span className="text-sm text-muted">Publié le {new Date(p.date_publication).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>
                    </span>
                    <span className="text-right">
                      {d ? (
                        <><b className="block font-titre text-lg">{nombre(d.vues)}</b><small className="text-xs text-muted">vues</small></>
                      ) : <small className="text-xs font-bold text-muted">à venir</small>}
                    </span>
                  </button>
                  {ouvre && <Detail releves={p.statistique} />}
                  {ouvre && p.instagram_url && (
                    <a href={p.instagram_url} target="_blank" rel="noreferrer" className="text-sm font-extrabold text-lagoon underline">Voir sur Instagram</a>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="insight m-0">Ce qui marche nourrit tes prochaines idées : on cherche des formats proches de ton meilleur post.</p>
        </>
      )}
    </Ecran>
  );
}

function dernier(p: PostPublie): Releve | undefined {
  return p.statistique[p.statistique.length - 1];
}

// L'évolution des vues, jour après jour, en barres simples
function Detail({ releves }: { releves: Releve[] }) {
  if (!releves.length) return <p className="m-0 text-sm text-muted">Pas encore de chiffres : touche « Mettre à jour » pour les lire sur Instagram.</p>;
  const max = Math.max(...releves.map((r) => r.vues), 1);
  const d = releves[releves.length - 1];
  return (
    <div className="apparait flex flex-col gap-3 border-t border-line pt-3">
      <div className="flex h-28 items-end gap-2" role="img" aria-label="Vues par jour">
        {releves.map((r) => (
          <div key={r.date_releve} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[11px] font-extrabold text-lagoon">{nombre(r.vues)}</span>
            <i className="block w-full rounded-t-lg bg-lagoon" style={{ height: `${Math.max(6, (r.vues / max) * 80)}px` }} />
            <small className="text-[10px] font-bold text-muted">{new Date(`${r.date_releve}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <span className="chip">{nombre(d.vues)} vues</span>
        <span className="chip">{nombre(d.jaime)} j&apos;aime</span>
        <span className="chip">{nombre(d.commentaires)} commentaires</span>
      </div>
    </div>
  );
}
