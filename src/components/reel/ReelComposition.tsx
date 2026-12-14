"use client";
// Le montage automatique du Reel, avec Remotion.
// Il suit le storyboard de Gemini : un plan = un passage d'un clip de Léa, coupé à la durée du plan,
// avec son texte à l'écran animé, un « punch » d'entrée, un étalonnage léger, des transitions,
// et une fin à la marque.
//
// Exemple : « Lui vs elle » en 3 plans de 3 s → 9 s de clips + 1,2 s de fin = un Reel d'environ 10 s.
// Un rush long marche aussi : debut_s dit où commence le bon passage (choisi par Gemini).
// Le même composant sert à l'aperçu (Player), au rendu MP4 dans le téléphone (renderMediaOnWeb)
// et au rendu sur ordinateur (scripts/rendu-reel.mjs).

import { AbsoluteFill, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Audio, Video } from "@remotion/media";
import { REGLAGES_DEFAUT, type Reglages } from "../../../supabase/functions/_shared/montage";
import { loadFont } from "@remotion/fonts";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";

// Polices rangées dans public/fonts (même origine : obligatoire pour le rendu dans le navigateur)
const OUTFIT = "Outfit Reel";
const SERIF = "Instrument Serif Reel";
if (typeof window !== "undefined") {
  loadFont({ family: OUTFIT, url: staticFile("fonts/outfit-latin-800-normal.woff2"), weight: "800" });
  loadFont({ family: OUTFIT, url: staticFile("fonts/outfit-latin-600-normal.woff2"), weight: "600" });
  loadFont({ family: SERIF, url: staticFile("fonts/instrument-serif-latin-400-italic.woff2"), style: "italic" });
}

export const FPS = 30;
export const LARGEUR = 1080;
export const HAUTEUR = 1920;
const FIN = 36;       // la fin à la marque (1,2 s)
// Images de transition entre deux plans, selon le réglage
const DUREE_TRANSITION: Record<Reglages["transitions"], number> = { douces: 10, rapides: 6, aucune: 0 };
const FILTRE: Record<Reglages["etalonnage"], string> = {
  naturel: "none",
  chaud: "sepia(.18) saturate(1.2) contrast(1.05) brightness(1.03)",
  froid: "saturate(.9) hue-rotate(-8deg) contrast(1.06)",
  punchy: "contrast(1.08) saturate(1.15)",
  noir_et_blanc: "grayscale(1) contrast(1.15)",
};

export interface PlanReel {
  src: string | null;            // lien du clip ou de la photo ; null = plan pas encore filmé
  type: "video" | "photo";
  duree_s: number;               // durée du plan dans le Reel
  texte_ecran: string | null;
  role: "accroche" | "coeur" | "chute";
  debut_s?: number;              // où commence le passage dans le clip (rush long)
  vitesse?: number;              // 0.5 = ralenti
  paysage?: boolean;             // clip filmé à l'horizontale : cadré au carré sur fond flouté
}

export interface ReelProps extends Record<string, unknown> {
  plans: PlanReel[];
  compte: string;   // « magwear », sans @
  serveur?: boolean; // rendu sur ordinateur ou serveur : lecture vidéo par ffmpeg (plus fiable)
  reglages?: Reglages;    // post.montage (taille du texte, transitions, étalonnage...)
  musique?: string | null; // extrait du son Instagram choisi : seulement pour l'aperçu (Instagram l'ajoute à la publication)
}

const imagesDuPlan = (p: PlanReel) => Math.max(1, Math.round(Math.min(Math.max(p.duree_s, 0.5), 15) * FPS));
const source = (src: string) => (/^(https?:|blob:|data:)/.test(src) ? src : staticFile(src));

// Durée totale : les plans + la fin, moins le chevauchement des transitions
export function dureeReel(plans: PlanReel[], reglages: Reglages = REGLAGES_DEFAUT): number {
  const fin = reglages.fin ? FIN : 0;
  const nbTransitions = reglages.fin ? plans.length : Math.max(0, plans.length - 1);
  const somme = plans.reduce((t, p) => t + imagesDuPlan(p), 0) + fin;
  return Math.max(FPS, somme - DUREE_TRANSITION[reglages.transitions] * nbTransitions);
}

export function ReelComposition({ plans, compte, serveur, reglages = REGLAGES_DEFAUT, musique }: ReelProps) {
  const t = DUREE_TRANSITION[reglages.transitions];
  const elements = plans.flatMap((p, i) => {
    const plan = (
      <TransitionSeries.Sequence key={`p${i}`} durationInFrames={imagesDuPlan(p)}>
        <Plan plan={p} numero={i + 1} serveur={serveur} reglages={reglages} />
      </TransitionSeries.Sequence>
    );
    const dernier = i === plans.length - 1;
    if (t === 0 || (dernier && !reglages.fin)) return [plan];
    return [plan, (
      <TransitionSeries.Transition
        key={`t${i}`}
        presentation={reglages.transitions === "douces" || dernier || i % 2 === 1 ? fade() : slide({ direction: "from-right" })}
        timing={linearTiming({ durationInFrames: t })}
      />
    )];
  });
  return (
    <AbsoluteFill style={{ backgroundColor: "#120B1A" }}>
      <TransitionSeries>
        {elements}
        {reglages.fin && (
          <TransitionSeries.Sequence durationInFrames={FIN}>
            <Fin compte={compte} />
          </TransitionSeries.Sequence>
        )}
      </TransitionSeries>
      {musique ? <Audio src={musique} volume={0.8} /> : null}
    </AbsoluteFill>
  );
}

function Media({ plan, style, muet, serveur, volume = 1 }: { plan: PlanReel; style: React.CSSProperties; muet?: boolean; serveur?: boolean; volume?: number }) {
  if (!plan.src) return null;
  if (plan.type === "photo") return <Img src={source(plan.src)} style={{ ...style, objectFit: "cover" }} />;
  if (serveur) {
    return (
      <OffthreadVideo src={source(plan.src)} style={{ ...style, objectFit: "cover" }}
        trimBefore={plan.debut_s ? Math.round(plan.debut_s * FPS) : undefined} playbackRate={plan.vitesse ?? 1} muted={muet || volume === 0} volume={volume} />
    );
  }
  return (
    <Video
      src={source(plan.src)}
      objectFit="cover"
      style={style}
      trimBefore={plan.debut_s ? Math.round(plan.debut_s * FPS) : undefined}
      playbackRate={plan.vitesse ?? 1}
      muted={muet || volume === 0}
      volume={volume}
    />
  );
}

function Plan({ plan, numero, serveur, reglages }: { plan: PlanReel; numero: number; serveur?: boolean; reglages: Reglages }) {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  // Le « punch » d'entrée (zoom qui se pose en 0,2 s), puis une poussée lente : l'image ne reste jamais figée
  const punch = interpolate(f, [0, 6], [1.14, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const pousse = interpolate(f, [6, durationInFrames], [1, plan.role === "accroche" ? 1.08 : 1.04], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const zoom = punch * pousse;
  const filtre = FILTRE[reglages.etalonnage];
  const plein: React.CSSProperties = { width: "100%", height: "100%", ...(filtre !== "none" ? { filter: filtre } : {}) };
  const volume = reglages.son_video / 100;

  return (
    <AbsoluteFill style={{ backgroundColor: "#120B1A", overflow: "hidden" }}>
      {!plan.src ? (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", border: "6px dashed rgba(255,255,255,.25)" }}>
          <div style={{ fontFamily: OUTFIT, color: "rgba(255,255,255,.6)", fontSize: 56, fontWeight: 600 }}>Plan {numero} à filmer</div>
        </AbsoluteFill>
      ) : plan.paysage ? (
        <>
          {/* Fond : le même clip en tout petit, flouté puis agrandi (un grand flou direct fait des artefacts) */}
          <AbsoluteFill>
            <div style={{ width: 216, height: 384, transform: "scale(5.4)", transformOrigin: "0 0", filter: "blur(6px) brightness(.5) saturate(1.2)" }}>
              <Media plan={plan} style={{ width: "100%", height: "100%" }} muet serveur={serveur} />
            </div>
          </AbsoluteFill>
          {/* Devant : le clip cadré au carré */}
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 1080, height: 1080, overflow: "hidden", borderRadius: 8, boxShadow: "0 30px 80px rgba(0,0,0,.5)" }}>
              <div style={{ width: "100%", height: "100%", transform: `scale(${zoom})` }}>
                <Media plan={plan} style={plein} serveur={serveur} volume={volume} />
              </div>
            </div>
          </AbsoluteFill>
        </>
      ) : (
        <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
          <Media plan={plan} style={plein} serveur={serveur} volume={volume} />
        </AbsoluteFill>
      )}
      {/* Dégradés haut et bas pour que le texte reste lisible sur n'importe quelle image */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 32%, rgba(0,0,0,0) 80%, rgba(0,0,0,.35) 100%)" }} />
      {plan.texte_ecran ? <TexteEcran texte={plan.texte_ecran} role={plan.role} reglages={reglages} /> : null}
    </AbsoluteFill>
  );
}

// Le texte à l'écran façon CapCut : gros mots blancs cernés de sombre, qui tombent un par un.
// Les chiffres (ou le dernier mot) ressortent en couleur de la marque.
export function decouperMots(texte: string): string[] {
  const bruts = texte.replace(/^«\s*|\s*»$/g, "").replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, "$1\u00a0").split(/[ \t\n]+/).filter(Boolean); // \s couperait aussi l'espace insécable
  // « POV : » : la ponctuation isolée reste collée au mot d'avant
  return bruts.reduce<string[]>((acc, m) => {
    if (/^[:!?;»]+$/.test(m) && acc.length) acc[acc.length - 1] += "\u00a0" + m;
    else acc.push(m);
    return acc;
  }, []);
}

function TexteEcran({ texte, role, reglages }: { texte: string; role: PlanReel["role"]; reglages: Reglages }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const mots = decouperMots(texte);
  const avecChiffre = mots.some((m) => /\d/.test(m));
  const echelle = { petit: 0.72, moyen: 1, grand: 1.25 }[reglages.texte];
  const style = reglages.style_texte;
  const taille = Math.round((role === "accroche" ? 100 : 90) * echelle * (style === "minimal" ? 0.75 : 1));

  return (
    <AbsoluteFill style={{ top: "10%", height: "auto", alignItems: "center", padding: "0 64px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: style === "bulle" ? "12px 12px" : `0 ${Math.round(taille * 0.24)}px`, transform: `rotate(${role === "accroche" && style !== "minimal" ? -3 : 0}deg)` }}>
        {mots.map((m, i) => {
          const s = spring({ frame: f - 1 - i * 3, fps, config: { damping: 11, stiffness: 220 } });
          const fort = avecChiffre ? /\d/.test(m) : i === mots.length - 1;
          const commun: React.CSSProperties = {
            fontFamily: OUTFIT, fontSize: taille, lineHeight: 1.12, letterSpacing: "-0.015em", display: "inline-block",
            opacity: interpolate(s, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }),
          };
          if (style === "bulle") {
            return <span key={i} style={{ ...commun, fontWeight: 800, color: "#1B1124", backgroundColor: fort ? reglages.couleur : "#FFFDF8", padding: "10px 20px 12px", borderRadius: 20, boxShadow: "0 12px 34px rgba(0,0,0,.35)", transform: `translateY(${(1 - s) * 30}px) scale(${0.75 + s * 0.25})` }}>{m}</span>;
          }
          if (style === "minimal") {
            return <span key={i} style={{ ...commun, fontWeight: 600, color: fort ? reglages.couleur : "#FFFFFF", textShadow: "0 3px 14px rgba(0,0,0,.7)", transform: `translateY(${(1 - s) * 14}px)` }}>{m}</span>;
          }
          return (
            <span key={i} style={{
              ...commun, fontWeight: 800, color: fort ? reglages.couleur : "#FFFFFF",
              WebkitTextStroke: `${Math.round(12 * echelle)}px #120B1A`, paintOrder: "stroke fill",
              textShadow: "0 8px 22px rgba(0,0,0,.45)",
              transform: `translateY(${(1 - s) * -40}px) scale(${1.35 - s * 0.35})`,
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
      <div style={{ fontFamily: SERIF, fontStyle: "italic", color: "#7FD3C8", fontSize: 170, transform: `scale(${0.82 + s * 0.18})`, opacity: s }}>
        {compte}
      </div>
      <div style={{ fontFamily: OUTFIT, fontWeight: 600, color: "#FFF8EC", fontSize: 46, marginTop: 6, opacity: interpolate(f, [8, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        @{compte}
      </div>
    </AbsoluteFill>
  );
}
