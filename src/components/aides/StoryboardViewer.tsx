"use client";
// Écran « Comment filmer » : le storyboard plan par plan.
// En haut, la barre de progression (largeur = durée de chaque plan).
// Au milieu, le Reel source (intégré) à côté du schéma de cadrage du plan.
// En bas, sous le pouce : plan précédent, « Filmer ce plan », plan suivant.

import { useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import type { Storyboard } from "../../../supabase/functions/_shared/aides";

const LIBELLE_CADRAGE: Record<string, string> = {
  tres_large: "Très large", large: "Plan large", moyen: "Plan moyen", serre: "Plan serré", gros_plan: "Gros plan", detail: "Détail",
};
const LIBELLE_ANGLE: Record<string, string> = {
  face: "De face", cote_gauche: "Côté gauche", cote_droit: "Côté droit", dessus: "Vu de dessus",
  contre_plongee: "Vu d'en bas", plongee: "Vu d'en haut", dos: "De dos",
};
const LIBELLE_MOUVEMENT: Record<string, string> = {
  fixe: "Téléphone fixe", main: "À la main", travelling: "Tu avances", panoramique: "Tu pivotes", zoom: "Zoom",
};

export interface StoryboardViewerProps {
  storyboard: Storyboard;
  urlPost: string;                         // lien du post source (idee.url_post)
  onFilmer?: (numeroPlan: number) => void; // ouvrir la caméra ou l'envoi de média pour ce plan
}

export function StoryboardViewer({ storyboard, urlPost, onFilmer }: StoryboardViewerProps) {
  const [i, setI] = useState(0);
  const [voirMontage, setVoirMontage] = useState(false);
  const plans = storyboard.plans;
  const p = plans[i];
  const dernier = i === plans.length - 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 420, margin: "0 auto", padding: 16, minHeight: "100dvh" }}>
      <header style={{ display: "flex", justifyContent: "space-between", fontSize: 13, opacity: 0.7 }}>
        <span>{storyboard.titre}</span>
        <span>Plan {i + 1} sur {plans.length} · {storyboard.duree_totale_s} s</span>
      </header>

      <div style={{ display: "flex", gap: 4 }} aria-hidden>
        {plans.map((q, j) => (
          <button key={j} onClick={() => setI(j)} style={{
            flex: q.duree_s, height: 5, borderRadius: 3, border: 0, padding: 0, cursor: "pointer",
            background: j <= i ? "currentColor" : "rgba(127,127,127,.3)",
          }} />
        ))}
      </div>

      {/* Le Reel source en entier (hauteur limitée : on garde la vidéo, on coupe les commentaires) */}
      <div style={{ position: "relative", maxHeight: "46dvh", overflow: "hidden", borderRadius: 12 }}>
        <ReelSource url={urlPost} />
        {p.debut_source && (
          <span style={{ position: "absolute", top: 8, right: 8, fontSize: 12, background: "rgba(0,0,0,.75)", color: "#fff", padding: "3px 9px", borderRadius: 8 }}>
            Regarde à {p.debut_source}
          </span>
        )}
      </div>

      {/* Ton cadre à gauche, les réglages du plan à droite */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1fr)", gap: 12, alignItems: "start" }}>
        <div style={{ border: "1px solid rgba(127,127,127,.35)", borderRadius: 12, aspectRatio: "9 / 14", position: "relative", overflow: "hidden" }}>
          <Cadre cadrage={p.cadrage} figures={p.figures} mouvement={p.mouvement} />
          <span style={{ position: "absolute", left: 6, bottom: 6, fontSize: 11, opacity: 0.7 }}>Ton cadre</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 12 }}>
            {[`${p.duree_s} s`, LIBELLE_CADRAGE[p.cadrage], LIBELLE_ANGLE[p.angle], LIBELLE_MOUVEMENT[p.mouvement]].map((t) => (
              <span key={t} style={{ padding: "3px 8px", borderRadius: 8, background: "rgba(127,127,127,.15)" }}>{t}</span>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.4 }}>{p.action}</p>
        </div>
      </div>

      {p.texte_ecran && (
        <p style={{ margin: 0, fontSize: 14, padding: "8px 10px", borderRadius: 8, background: "rgba(212,83,126,.14)" }}>
          Texte à l&apos;écran : « {p.texte_ecran} »
        </p>
      )}
      {p.astuce && <p style={{ margin: 0, fontSize: 14, opacity: 0.75 }}>Astuce : {p.astuce}</p>}

      {dernier && (
        <section style={{ borderTop: "1px solid rgba(127,127,127,.3)", paddingTop: 10, fontSize: 14 }}>
          <button onClick={() => setVoirMontage(!voirMontage)} style={{ background: "none", border: 0, padding: 0, fontSize: 15, cursor: "pointer", color: "inherit" }}>
            {voirMontage ? "Masquer le montage" : "Voir comment monter"}
          </button>
          {voirMontage && (
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, lineHeight: 1.6 }}>
              <li>Rythme : {storyboard.montage.rythme}</li>
              <li>Transitions : {storyboard.montage.transitions}</li>
              <li>Musique : {storyboard.montage.musique}</li>
              <li>Sous-titres : {storyboard.montage.sous_titres ? "oui" : "non"}</li>
              <li>Outil : {storyboard.montage.outil}</li>
              {storyboard.materiel.length > 0 && <li>Matériel : {storyboard.materiel.join(", ")}</li>}
            </ul>
          )}
        </section>
      )}

      <nav style={barre}>
        <button aria-label="Plan précédent" disabled={i === 0} onClick={() => setI(i - 1)} style={btnRond}>‹</button>
        <button onClick={() => onFilmer?.(p.numero)} style={{ ...btnRond, flex: 1, background: "var(--foreground)", color: "var(--background)", fontSize: 16, fontWeight: 600 }}>
          Filmer ce plan
        </button>
        <button aria-label="Plan suivant" disabled={dernier} onClick={() => setI(i + 1)} style={btnRond}>›</button>
      </nav>
    </div>
  );
}

// Barre du bas : toujours au-dessus du contenu (et du lecteur Instagram), fond opaque
export const barre: React.CSSProperties = {
  display: "flex", gap: 8, position: "sticky", bottom: 0, zIndex: 10,
  margin: "auto -16px 0", padding: "12px 16px 16px", background: "var(--background)",
};

const btnRond: React.CSSProperties = {
  minWidth: 52, height: 52, borderRadius: 16, border: "1px solid rgba(127,127,127,.4)", background: "transparent",
  fontSize: 22, cursor: "pointer", color: "inherit",
};
