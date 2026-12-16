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

import { AbsoluteFill, Freeze, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Audio, Video } from "@remotion/media";
import { REGLAGES_DEFAUT, STYLES, transitionsDuStyle, CORRECTION_NEUTRE, type Correction, type ImageDetail, type Reglages, type StyleMontage, type TypeTransition } from "../../../supabase/functions/_shared/montage";
import { ImageEtalonnee, type ReglageImage } from "./ImageEtalonnee";
import { loadFont } from "@remotion/fonts";
import { TransitionSeries, linearTiming, type TransitionPresentation, type TransitionPresentationComponentProps } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";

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
// Les transitions, comme dans les montages qui marchent sur Instagram.
// Chaque type reçoit l'image qui part (exiting) ou celle qui arrive (entering), et l'avancement p de 0 à 1.
type PropsTransition = TransitionPresentationComponentProps<{ type: TypeTransition }>;
const cloche = (p: number) => Math.sin(Math.PI * p); // 0 → 1 → 0

function Transition({ children, presentationDirection, presentationProgress: p, passedProps }: PropsTransition) {
  const entre = presentationDirection === "entering";
  let style: React.CSSProperties = {};
  let voile: React.ReactNode = null;
  switch (passedProps.type) {
    case "zoom": // l'image fonce vers nous, la suivante se pose : la transition des Reels sport
      style = entre ? { opacity: Math.min(1, p * 2), transform: `scale(${1.4 - 0.4 * Easing.out(Easing.cubic)(p)})` }
        : { transform: `scale(${1 + 0.6 * Easing.in(Easing.cubic)(p)})` };
      break;
    case "fouet": // coup de fouet : la caméra « file » sur le côté
      style = entre ? { transform: `translateX(${(1 - p) * 100}%) skewX(${-10 * cloche(p)}deg)` }
        : { transform: `translateX(${-p * 100}%) skewX(${-10 * cloche(p)}deg)` };
      break;
    case "flash":
      style = entre ? { opacity: p > 0.5 ? 1 : 0 } : {};
      if (entre) voile = <AbsoluteFill style={{ backgroundColor: "#FFFFFF", opacity: cloche(p) }} />;
      break;
    case "fondu_lumiere": // fondu avec un halo chaud qui passe : doux, émouvant
      style = entre ? { opacity: p, transform: `scale(${1.05 - 0.05 * p})` } : { transform: `scale(${1 + 0.03 * p})` };
      if (entre) voile = <AbsoluteFill style={{ background: "radial-gradient(circle at 70% 30%, rgba(255,214,160,.95), rgba(255,170,120,.35) 45%, rgba(255,150,100,0) 75%)", opacity: 0.75 * cloche(p), mixBlendMode: "screen" }} />;
      break;
    case "zoom_doux":
      style = entre ? { opacity: p, transform: `scale(${1.1 - 0.1 * p})` } : { transform: `scale(${1 + 0.04 * p})` };
      break;
    case "glisse":
      style = entre ? { opacity: p, transform: `translateY(${(1 - p) * 14}%)` } : { opacity: 1 - p * 0.3 };
      break;
    case "rebond":
      style = entre ? { opacity: Math.min(1, p * 3), transform: `scale(${0.55 + 0.45 * Easing.out(Easing.back(2))(p)})` }
        : { transform: `scale(${1 - 0.1 * p})` };
      break;
  }
  return <AbsoluteFill style={style}>{children}{voile}</AbsoluteFill>;
}
const transition = (type: TypeTransition): TransitionPresentation<{ type: TypeTransition }> => ({ component: Transition, props: { type } });

// Le style de ce Reel et ses transitions (« aucune » dans les réglages : coupes nettes partout)
function plansDuMontage(plans: PlanReel[], reglages: Reglages, style: StyleMontage) {
  // Deux morceaux d'une même prise s'enchaînent toujours en coupe nette : on zoome, on ne change pas de scène
  const liste = transitionsDuStyle(style, plans.length)
    .map((t, i) => (plans[i].prise && plans[i + 1]?.prise && plans[i].src === plans[i + 1].src ? { type: "coupe" as TypeTransition, images: 0 } : t));
  return reglages.transitions === "aucune" ? liste.map(() => ({ type: "coupe" as TypeTransition, images: 0 })) : liste;
}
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
  correction?: Correction;       // exposition et blancs du clip, mesurés avant le montage (src/lib/lumiere.ts)
  // Une prise coupée en morceaux (voir decouperPrise) :
  prise?: boolean;
  texte_pose?: boolean;          // le texte est déjà à l'écran : pas d'animation d'entrée
  recadrage?: { x: number; y: number; force: number } | null; // zoom sur une personne
  fige?: boolean;                // image arrêtée
  noir_et_blanc?: boolean;
  paysage?: boolean;             // clip filmé à l'horizontale : cadré au carré sur fond flouté
  photo_entiere?: boolean;       // photo 4:5 d'un diaporama : montrée en entier sur fond flouté (en plein écran, on perdrait les côtés)
}

export interface ReelProps extends Record<string, unknown> {
  plans: PlanReel[];
  compte: string;   // « magwear », sans @
  serveur?: boolean; // rendu sur ordinateur ou serveur : lecture vidéo par ffmpeg (plus fiable)
  reglages?: Reglages;    // post.montage (taille du texte, transitions, étalonnage...)
  musique?: string | null; // le son choisi (Instagram ou celui de la vidéo d'origine) : mixé dans le Reel monté
  musique_debut_s?: number; // où commence la musique (son de l'original : au début du passage reproduit)
  style?: StyleMontage;     // le style de montage (d'après la niche) ; reglages.style passe devant
}

const imagesDuPlan = (p: PlanReel) => Math.max(1, Math.round(Math.min(Math.max(p.duree_s, 0.5), 40) * FPS));
const source = (src: string) => (/^(https?:|blob:|data:)/.test(src) ? src : staticFile(src));

// Durée totale : les plans + la fin, moins le chevauchement des transitions
export function dureeReel(plans: PlanReel[], reglages: Reglages = REGLAGES_DEFAUT, style: StyleMontage = "dynamique"): number {
  const st = reglages.style ?? style;
  const chevauchement = plansDuMontage(plans, reglages, st).reduce((t, x) => t + x.images, 0) + (reglages.fin && plans.length ? 10 : 0);
  const somme = plans.reduce((t, p) => t + imagesDuPlan(p), 0) + (reglages.fin ? FIN : 0);
  return Math.max(FPS, somme - chevauchement);
}

export function ReelComposition({ plans, compte, serveur, reglages = REGLAGES_DEFAUT, musique, musique_debut_s, style = "dynamique" }: ReelProps) {
  const st = reglages.style ?? style;
  const detail = STYLES[st];
  const passages = plansDuMontage(plans, reglages, st);
  const elements = plans.flatMap((p, i) => {
    const sortie = passages[i]?.images ?? 0;
    const plan = (
      <TransitionSeries.Sequence key={`p${i}`} durationInFrames={imagesDuPlan(p)}>
        <Plan plan={p} numero={i + 1} serveur={serveur} reglages={reglages} sousMusique={!!musique} sortie={sortie} poussee={detail.poussee} punch={detail.punch} image={detail.image} />
      </TransitionSeries.Sequence>
    );
    const dernier = i === plans.length - 1;
    if (dernier) {
      if (!reglages.fin) return [plan];
      return [plan, <TransitionSeries.Transition key="tfin" presentation={fade()} timing={linearTiming({ durationInFrames: 10 })} />];
    }
    if (!sortie) return [plan];
    return [plan, (
      <TransitionSeries.Transition
        key={`t${i}`}
        presentation={transition(passages[i].type) as unknown as TransitionPresentation<Record<string, unknown>>}
        timing={linearTiming({ durationInFrames: sortie, easing: Easing.inOut(Easing.cubic) })}
      />
    )];
  });
  return (
    <AbsoluteFill style={{ backgroundColor: "#120B1A" }}>
      <TransitionSeries>
        {elements}
        {reglages.fin && (
          <TransitionSeries.Sequence durationInFrames={FIN}>
            <Fin compte={compte} couleur={reglages.couleur} />
          </TransitionSeries.Sequence>
        )}
      </TransitionSeries>
      {/* Style émotion : un voile chaud et doux, comme une lumière de fin de journée */}
      {detail.lumiere && <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, rgba(255,200,150,.10), rgba(60,20,10,.28) 100%)", mixBlendMode: "soft-light", pointerEvents: "none" }} />}
      {reglages.lumiere !== "aucune" && <Lumiere image={detail.image} force={reglages.lumiere === "forte" ? 1.7 : 1} />}
      {musique ? <Musique src={musique} debut={musique_debut_s ?? 0} /> : null}
    </AbsoluteFill>
  );
}

function Media({ plan, style, muet, serveur, volume = 1, etalonnage, hauteur = HAUTEUR }: { plan: PlanReel; style: React.CSSProperties; muet?: boolean; serveur?: boolean; volume?: number; etalonnage?: ReglageImage; hauteur?: number }) {
  if (!plan.src) return null;
  if (etalonnage) {
    return <ImageEtalonnee reglage={etalonnage} largeur={LARGEUR} hauteur={hauteur} filtre={style.filter} type={plan.type} src={source(plan.src)}
      recadrage={plan.paysage ? null : plan.recadrage}
      debut={plan.debut_s ? Math.round(plan.debut_s * FPS) : undefined} vitesse={plan.vitesse ?? 1} volume={muet ? 0 : volume} />;
  }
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

// Agrandit l'image autour d'un point, sans jamais montrer de bord noir
function transformRecadrage({ x, y, force }: { x: number; y: number; force: number }): React.CSSProperties {
  const decale = (c: number) => Math.min(0, Math.max(1 - force, 0.5 - c * force)) * 100;
  return { transform: `translate(${decale(x)}%, ${decale(y)}%) scale(${force})`, transformOrigin: "0 0" };
}

function Plan({ plan, numero, serveur, reglages, sousMusique, sortie, poussee: zoomLent, punch: avecPunch, image }: {
  plan: PlanReel; numero: number; serveur?: boolean; reglages: Reglages; sousMusique?: boolean;
  image: ImageDetail;
  sortie: number; poussee: number; punch: boolean; // images de la transition de sortie, zoom lent et punch du style
}) {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  // Le « punch » d'entrée (zoom qui se pose en 0,2 s), puis une poussée lente : l'image ne reste jamais figée
  const punch = !plan.prise && (avecPunch || plan.role === "accroche") ? interpolate(f, [0, 7], [1.1, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 1;
  const pousse = interpolate(f, [0, durationInFrames], [1, zoomLent], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const zoom = plan.prise ? 1 : punch * pousse;
  // Les couleurs : « punchy » (le réglage par défaut) prend celles du style, les autres gardent leur filtre.
  // Sur le serveur, un vrai étalonnage (ImageEtalonnee) ; dans le téléphone (aperçu, secours), un filtre simple équivalent.
  const correction = plan.correction ?? CORRECTION_NEUTRE;
  const duStyle = reglages.etalonnage === "punchy";
  const simple = duStyle
    ? `brightness(${(1 + (1 - correction.gamma) * 0.7).toFixed(3)}) contrast(${(1 + image.contraste * 0.18).toFixed(3)}) saturate(${image.saturation})`
    : FILTRE[reglages.etalonnage];
  const filtre = [serveur && duStyle ? "none" : simple, plan.noir_et_blanc && !serveur ? "grayscale(1)" : "none"].filter((x) => x !== "none").join(" ") || "none";
  const force = reglages.lumiere === "aucune" ? 0 : reglages.lumiere === "forte" ? 1.7 : 1;
  const etalonnage: ReglageImage | undefined = serveur
    ? { correction, image: duStyle ? image : null, halo: Math.min(0.8, image.halo * force), grain: image.grain * force, gris: plan.noir_et_blanc } : undefined;
  const plein: React.CSSProperties = { width: "100%", height: "100%", ...(filtre !== "none" ? { filter: filtre } : {}) };
  // Avec une musique, le son des clips passe en fond (sinon le bruit du tournage couvre la musique)
  const volume = (reglages.son_video / 100) * (sousMusique ? 0.25 : 1);
  const hauteurCadre = plan.photo_entiere ? 1350 : 1080;

  return (
    <AbsoluteFill style={{ backgroundColor: "#120B1A", overflow: "hidden" }}>
      {!plan.src ? (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", border: "6px dashed rgba(255,255,255,.25)" }}>
          <div style={{ fontFamily: OUTFIT, color: "rgba(255,255,255,.6)", fontSize: 56, fontWeight: 600 }}>Plan {numero} à filmer</div>
        </AbsoluteFill>
      ) : plan.paysage || plan.photo_entiere ? (
        <>
          {/* Fond : le même clip en tout petit, flouté puis agrandi (un grand flou direct fait des artefacts) */}
          <AbsoluteFill>
            <div style={{ width: 216, height: 384, transform: "scale(5.4)", transformOrigin: "0 0", filter: "blur(6px) brightness(.5) saturate(1.2)" }}>
              <Media plan={plan} style={{ width: "100%", height: "100%" }} muet serveur={serveur} />
            </div>
          </AbsoluteFill>
          {/* Devant : le clip cadré au carré, ou la photo entière en 4:5 */}
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 1080, height: hauteurCadre, overflow: "hidden", borderRadius: plan.photo_entiere ? 0 : 8, boxShadow: "0 30px 80px rgba(0,0,0,.5)" }}>
              <div style={{ width: "100%", height: "100%", transform: `scale(${zoom})` }}>
                <Media plan={plan} style={plein} serveur={serveur} volume={volume} etalonnage={etalonnage} hauteur={hauteurCadre} />
              </div>
            </div>
          </AbsoluteFill>
        </>
      ) : (
        <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
          {/* Le zoom sur une personne : sur le serveur, dans l'étalonnage (il garde le détail d'un clip 4K) ; ici, pour l'aperçu */}
          <AbsoluteFill style={plan.recadrage && !serveur ? transformRecadrage(plan.recadrage) : undefined}>
            <Freeze frame={0} active={!!plan.fige}>
              <Media plan={plan} style={plein} serveur={serveur} volume={plan.fige ? 0 : volume} etalonnage={etalonnage} />
            </Freeze>
          </AbsoluteFill>
        </AbsoluteFill>
      )}
      {/* Dégradés haut et bas pour que le texte reste lisible sur n'importe quelle image */}
      {!(plan.photo_entiere && !plan.texte_ecran) && <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 32%, rgba(0,0,0,0) 80%, rgba(0,0,0,.35) 100%)" }} />}
      {plan.texte_ecran ? (
        // Le texte s'efface juste avant le fondu : il ne se mélange pas avec celui du plan suivant
        <AbsoluteFill style={{ opacity: interpolate(f, [durationInFrames - sortie - 5, durationInFrames - sortie], [1, sortie ? 0 : 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
          <TexteEcran texte={plan.texte_ecran} role={plan.role} reglages={reglages} pose={plan.texte_pose} />
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
}

// La lumière posée sur tout le Reel : un reflet qui traverse lentement, des bords assombris.
// Elle est très légère et la même partout : c'est elle qui lie les plans entre eux.
function Lumiere({ image, force }: { image: ImageDetail; force: number }) {
  const f = useCurrentFrame();
  const t = f / FPS;
  const reflet = Math.min(0.85, image.reflet * force) * (0.65 + 0.35 * Math.sin(t * 1.1));
  const x = 88 + 14 * Math.sin(t * 0.55), y = 12 + 12 * Math.cos(t * 0.4);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ opacity: reflet * 0.6, background: `radial-gradient(ellipse 85% 48% at ${x}% ${y}%, rgba(${image.teinte_reflet},.85), rgba(${image.teinte_reflet},.28) 42%, rgba(${image.teinte_reflet},0) 100%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 78% 72% at 50% 48%, rgba(0,0,0,0) 55%, rgba(0,0,0,${Math.min(0.6, image.vignette * force)}) 125%)` }} />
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

function TexteEcran({ texte, role, reglages, pose }: { texte: string; role: PlanReel["role"]; reglages: Reglages; pose?: boolean }) {
  const image = useCurrentFrame();
  const f = pose ? image + 300 : image;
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
// La musique : arrive en douceur et s'éteint sur la dernière demi-seconde
function Musique({ src, debut }: { src: string; debut: number }) {
  const { durationInFrames } = useVideoConfig();
  return (
    <Audio src={source(src)} trimBefore={debut > 0 ? Math.round(debut * FPS) : undefined} volume={(f) => 0.8 * interpolate(f, [0, 8, durationInFrames - 15, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
  );
}

// Lisible sur la couleur de la marque : texte sombre sur couleur claire, blanc sur couleur foncée
function encre(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? "#1B1124" : "#FFFFFF";
}

function Fin({ compte, couleur }: { compte: string; couleur: string }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill style={{ backgroundColor: couleur, alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: SERIF, fontStyle: "italic", color: encre(couleur), fontSize: 170, transform: `scale(${0.82 + s * 0.18})`, opacity: s }}>
        {compte}
      </div>
      <div style={{ fontFamily: OUTFIT, fontWeight: 600, color: encre(couleur), fontSize: 46, marginTop: 6, opacity: interpolate(f, [8, 18], [0, 0.8], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        @{compte}
      </div>
    </AbsoluteFill>
  );
}
