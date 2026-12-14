"use client";
// Écran « Comment photographier » : les conseils de composition, image par image (photo ou carrousel).

import { useState } from "react";
import { Cadre } from "./Cadre";
import { ReelSource } from "./ReelSource";
import { barre } from "./StoryboardViewer";
import type { Composition } from "../../../supabase/functions/_shared/aides";

export interface CompositionViewerProps {
  composition: Composition;
  urlPost: string;
  onPhotographier?: (numeroImage: number) => void;
}

export function CompositionViewer({ composition, urlPost, onPhotographier }: CompositionViewerProps) {
  const [i, setI] = useState(0);
  const im = composition.images[i];
  const n = composition.images.length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 420, margin: "0 auto", padding: 16, minHeight: "100dvh" }}>
      <header style={{ display: "flex", justifyContent: "space-between", fontSize: 13, opacity: 0.7 }}>
        <span>{composition.titre}</span>
        {n > 1 && <span>Image {i + 1} sur {n}</span>}
      </header>

      <div style={{ maxHeight: "46dvh", overflow: "hidden", borderRadius: 12 }}>
        <ReelSource url={urlPost} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1fr)", gap: 12 }}>
        <div style={{ border: "1px solid rgba(127,127,127,.35)", borderRadius: 12, aspectRatio: "4 / 5", position: "relative", overflow: "hidden" }}>
          <Cadre cadrage={im.cadrage} figures={[{ label: im.sujet.slice(0, 18), position: im.position_sujet }]} />
          <span style={{ position: "absolute", left: 6, bottom: 6, fontSize: 11, opacity: 0.7 }}>Ton cadre</span>
        </div>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>{im.sujet}</p>
      </div>

      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", fontSize: 15 }}>
        <dt style={{ opacity: 0.6 }}>Lumière</dt><dd style={{ margin: 0 }}>{im.lumiere}</dd>
        <dt style={{ opacity: 0.6 }}>Décor</dt><dd style={{ margin: 0 }}>{im.decor}</dd>
        <dt style={{ opacity: 0.6 }}>Pose</dt><dd style={{ margin: 0 }}>{im.pose}</dd>
        {im.accessoires.length > 0 && (<><dt style={{ opacity: 0.6 }}>Accessoires</dt><dd style={{ margin: 0 }}>{im.accessoires.join(", ")}</dd></>)}
        <dt style={{ opacity: 0.6 }}>À éviter</dt><dd style={{ margin: 0 }}>{im.a_eviter}</dd>
      </dl>

      <nav style={barre}>
        {n > 1 && <button aria-label="Image précédente" disabled={i === 0} onClick={() => setI(i - 1)} style={btn}>‹</button>}
        <button onClick={() => onPhotographier?.(im.numero)} style={{ ...btn, flex: 1, background: "var(--foreground)", color: "var(--background)", fontSize: 16, fontWeight: 600 }}>
          Prendre la photo
        </button>
        {n > 1 && <button aria-label="Image suivante" disabled={i === n - 1} onClick={() => setI(i + 1)} style={btn}>›</button>}
      </nav>
    </div>
  );
}

const btn: React.CSSProperties = {
  minWidth: 52, height: 52, borderRadius: 16, border: "1px solid rgba(127,127,127,.4)", background: "transparent",
  fontSize: 22, cursor: "pointer", color: "inherit",
};
