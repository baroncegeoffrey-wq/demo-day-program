"use client";
// Le montage automatique du Reel, avec Remotion.
// Il suit le storyboard de Gemini : un plan = un clip de Léa, coupé à la durée du plan,
// avec son texte à l'écran animé, un léger zoom, une transition douce, et une fin à la marque.
//
// Exemple : « Lui vs elle » en 3 plans de 3 s → 9 s de clips + 1,2 s de fin = un Reel d'environ 10 s.
// Le même composant sert à l'aperçu (Player) et au rendu MP4 dans le téléphone (renderMediaOnWeb).

import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { loadFont as chargerOutfit } from "@remotion/google-fonts/Outfit";
import { loadFont as chargerSerif } from "@remotion/google-fonts/InstrumentSerif";

const outfit = typeof window !== "undefined" ? chargerOutfit("normal", { weights: ["600", "800"], subsets: ["latin"] }).fontFamily : "Outfit";
const serif = typeof window !== "undefined" ? chargerSerif("italic", { subsets: ["latin"] }).fontFamily : "Instrument Serif";

export const FPS = 30;
export const LARGEUR = 1080;
export const HAUTEUR = 1920;
const TRANSITION = 8; // images de fondu entre deux plans (environ 0,27 s)
const FIN = 36;       // la fin à la marque (1,2 s)

export interface PlanReel {
  src: string | null;            // lien du clip ou de la photo ; null = plan pas encore filmé
  type: "video" | "photo";
  duree_s: number;
  texte_ecran: string | null;
  role: "accroche" | "coeur" | "chute";
}

export interface ReelProps extends Record<string, unknown> {
  plans: PlanReel[];
  compte: string;   // « magwear », sans @
}

const imagesDuPlan = (p: PlanReel) => Math.max(1, Math.round(Math.min(Math.max(p.duree_s, 1), 15) * FPS));

// Durée totale : les plans + la fin, moins le chevauchement des transitions
export function dureeReel(plans: PlanReel[]): number {
  const somme = plans.reduce((t, p) => t + imagesDuPlan(p), 0) + FIN;
  return Math.max(FPS, somme - TRANSITION * plans.length);
}

export function ReelComposition({ plans, compte }: ReelProps) {
  return (
    <AbsoluteFill style={{ backgroundColor: "#2B1B3D" }}>
      <TransitionSeries>
        {plans.flatMap((p, i) => [
          <TransitionSeries.Sequence key={`p${i}`} durationInFrames={imagesDuPlan(p)}>
            <Plan plan={p} numero={i + 1} />
          </TransitionSeries.Sequence>,
          <TransitionSeries.Transition
            key={`t${i}`}
            presentation={i === plans.length - 1 ? fade() : i % 2 === 0 ? fade() : slide({ direction: "from-right" })}
            timing={linearTiming({ durationInFrames: TRANSITION })}
          />,
        ])}
        <TransitionSeries.Sequence durationInFrames={FIN}>
          <Fin compte={compte} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
}

function Plan({ plan, numero }: { plan: PlanReel; numero: number }) {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  // Léger zoom continu : l'image ne reste jamais figée, c'est ce qui donne le rythme
  const zoom = interpolate(f, [0, durationInFrames], [1, plan.role === "accroche" ? 1.1 : 1.05], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ backgroundColor: "#2B1B3D", overflow: "hidden" }}>
      {plan.src ? (
        <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
          {plan.type === "video"
            ? <Video src={plan.src} objectFit="cover" style={{ width: "100%", height: "100%" }} />
            : <Img src={plan.src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", border: "6px dashed rgba(255,255,255,.25)" }}>
          <div style={{ fontFamily: outfit, color: "rgba(255,255,255,.6)", fontSize: 56, fontWeight: 600 }}>Plan {numero} à filmer</div>
        </AbsoluteFill>
      )}
      {/* Dégradé en haut pour que le texte reste lisible sur n'importe quelle image */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 35%)" }} />
      {plan.texte_ecran ? <TexteEcran texte={plan.texte_ecran} role={plan.role} /> : null}
    </AbsoluteFill>
  );
}

// Le texte à l'écran façon Reels : des bulles blanches, mot par mot
function TexteEcran({ texte, role }: { texte: string; role: PlanReel["role"] }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const mots = texte.replace(/^«\s*|\s*»$/g, "").split(/\s+/).filter(Boolean);
  const taille = role === "accroche" ? 78 : 66;

  return (
    <AbsoluteFill style={{ top: "12%", height: "auto", alignItems: "center", padding: "0 70px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "14px 12px", transform: `rotate(${role === "accroche" ? -2 : 0}deg)` }}>
        {mots.map((m, i) => {
          const s = spring({ frame: f - 3 - i * 2, fps, config: { damping: 12, stiffness: 180 } });
          return (
            <span key={i} style={{
              fontFamily: outfit, fontWeight: 800, fontSize: taille, lineHeight: 1.1, color: "#2B1B3D",
              backgroundColor: "#FFFDF8", padding: "10px 20px", borderRadius: 22,
              boxShadow: "0 10px 30px rgba(0,0,0,.25)",
              opacity: interpolate(s, [0, 0.4], [0, 1], { extrapolateRight: "clamp" }),
              transform: `translateY(${(1 - s) * 30}px) scale(${0.7 + s * 0.3})`,
            }}>{m}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

// La fin : le nom de la marque, pour qu'on se souvienne d'où vient le Reel
function Fin({ compte }: { compte: string }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill style={{ backgroundColor: "#2B1B3D", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: serif, fontStyle: "italic", color: "#7FD3C8", fontSize: 150, transform: `scale(${0.8 + s * 0.2})`, opacity: s }}>
        {compte}
      </div>
      <div style={{ fontFamily: outfit, fontWeight: 600, color: "#FFF8EC", fontSize: 44, marginTop: 10, opacity: interpolate(f, [8, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        @{compte}
      </div>
    </AbsoluteFill>
  );
}
