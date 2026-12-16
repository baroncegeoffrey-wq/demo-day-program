"use client";
// Style « Velocity » : le montage sport des Reels qui cartonnent.
// Les coupes tombent sur le temps de la musique ; chaque plan accélère puis ralentit sur le moment fort,
// avec un flash blanc, un zoom qui claque, une secousse et un texte qui s'écrase à l'écran.
//
// Exemple : rameur à 2× pendant un temps, puis ralenti à 0,5× sur le coup de rame, flash, « 1 000 M RAMEUR ».
// Le plan de montage (morceaux, textes, flashs) est une simple liste : une IA (Gemini) peut l'écrire.

import { AbsoluteFill, Easing, OffthreadVideo, Sequence, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Audio, Video } from "@remotion/media";
import { loadFont } from "@remotion/fonts";

const OUTFIT = "Outfit Velocity";
const SERIF = "Instrument Serif Velocity";
if (typeof window !== "undefined") {
  loadFont({ family: OUTFIT, url: staticFile("fonts/outfit-latin-800-normal.woff2"), weight: "800" });
  loadFont({ family: SERIF, url: staticFile("fonts/instrument-serif-latin-400-italic.woff2"), style: "italic" });
}

export interface Morceau {
  de: number;        // image de début dans le Reel
  duree: number;     // en images
  src: string;
  debut_s: number;   // où on prend dans le clip
  vitesse: number;   // 2 = accéléré, 0.5 = ralenti
}
export interface TexteVelocity { de: number; duree: number; texte: string; bas?: boolean }
export interface VelocityProps extends Record<string, unknown> {
  morceaux: Morceau[];
  textes: TexteVelocity[];
  coups: number[];         // images où tombent les flashs (les temps forts)
  musique: string | null;
  compte: string;
  fin_de: number;          // image où commence la fin à la marque
  serveur?: boolean;
}

const src = (s: string) => (/^(https?:|blob:|data:)/.test(s) ? s : staticFile(s));

export function ReelVelocity({ morceaux, textes, coups, musique, compte, fin_de, serveur }: VelocityProps) {
  const f = useCurrentFrame();
  // Le dernier coup passé : flash, secousse et zoom partent de là
  const dernier = [...coups].reverse().find((c) => c <= f) ?? -100;
  const depuis = f - dernier;
  const flash = interpolate(depuis, [0, 5], [0.85, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const force = interpolate(depuis, [0, 9], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const dx = (random(`x${dernier}-${f}`) - 0.5) * 36 * force;
  const dy = (random(`y${dernier}-${f}`) - 0.5) * 36 * force;
  const punch = interpolate(depuis, [0, 7], [1.16, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0710" }}>
      <AbsoluteFill style={{ transform: `translate(${dx}px, ${dy}px) scale(${punch})`, filter: "contrast(1.14) saturate(1.25) brightness(1.03)" }}>
        {morceaux.map((m, i) => (
          <Sequence key={i} from={m.de} durationInFrames={m.duree}>
            <Pousse duree={m.duree} lent={m.vitesse < 1}>
              {serveur
                ? <OffthreadVideo src={src(m.src)} trimBefore={Math.round(m.debut_s * 30)} playbackRate={m.vitesse} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <Video src={src(m.src)} trimBefore={Math.round(m.debut_s * 30)} playbackRate={m.vitesse} muted objectFit="cover" style={{ width: "100%", height: "100%" }} />}
            </Pousse>
          </Sequence>
        ))}
      </AbsoluteFill>
      {/* Vignette : le regard va au centre */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,.55) 100%)" }} />
      {textes.map((t, i) => (
        <Sequence key={`t${i}`} from={t.de} durationInFrames={t.duree}>
          <Tampon texte={t.texte} bas={t.bas} />
        </Sequence>
      ))}
      <AbsoluteFill style={{ backgroundColor: "#FFFFFF", opacity: flash }} />
      <Sequence from={fin_de}>
        <Fin compte={compte} />
      </Sequence>
      {musique ? <Audio src={src(musique)} /> : null}
    </AbsoluteFill>
  );
}

// Une légère poussée pendant le ralenti : l'image respire
function Pousse({ duree, lent, children }: { duree: number; lent: boolean; children: React.ReactNode }) {
  const f = useCurrentFrame();
  const z = interpolate(f, [0, duree], [1, lent ? 1.09 : 1.02], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ transform: `scale(${z})` }}>{children}</AbsoluteFill>;
}

// Le texte qui s'écrase : énorme, puis il se pose ; les chiffres comptent jusqu'à leur valeur
function Tampon({ texte, bas }: { texte: string; bas?: boolean }) {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 12, stiffness: 260, mass: 0.6 } });
  const sortie = interpolate(f, [durationInFrames - 5, durationInFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lignes = texte.split("|");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: bas ? "flex-end" : "center", padding: bas ? "0 60px 300px" : "0 60px" }}>
      <div style={{ transform: `scale(${2.2 - s * 1.2}) rotate(${(1 - s) * -6}deg)`, opacity: Math.min(1, s * 2) * sortie, textAlign: "center" }}>
        {lignes.map((l, i) => (
          <div key={i} style={{
            fontFamily: OUTFIT, fontWeight: 800, textTransform: "uppercase", lineHeight: 0.95, letterSpacing: "-0.02em",
            fontSize: i === 0 ? 170 : 96, color: i === 0 ? "#FFFFFF" : "#7FD3C8",
            textShadow: "0 10px 40px rgba(0,0,0,.6), 0 0 2px rgba(0,0,0,.9)",
          }}>
            {i === 0 ? <Compteur texte={l} /> : l}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
}

function Compteur({ texte }: { texte: string }) {
  const f = useCurrentFrame();
  const m = texte.match(/^([\d\s ]+)(.*)$/);
  if (!m) return <>{texte}</>;
  const cible = parseInt(m[1].replace(/\D/g, ""), 10);
  const v = Math.round(interpolate(f, [0, 12], [0, cible], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }));
  return <>{v.toLocaleString("fr-FR")}{m[2]}</>;
}

function Fin({ compte }: { compte: string }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 13 } });
  return (
    <AbsoluteFill style={{ backgroundColor: "#2B1B3D", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: SERIF, fontStyle: "italic", color: "#7FD3C8", fontSize: 190, transform: `scale(${0.7 + s * 0.3})`, opacity: s }}>{compte}</div>
      <div style={{ fontFamily: OUTFIT, fontWeight: 800, color: "#FFF8EC", fontSize: 44, letterSpacing: ".2em", textTransform: "uppercase", opacity: interpolate(f, [8, 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        Bougez ensemble
      </div>
    </AbsoluteFill>
  );
}
