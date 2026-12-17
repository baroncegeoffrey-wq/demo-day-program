// Les réglages du montage automatique (colonne post.montage), et la retouche à la voix avec Gemini.
// Partagé par l'app (ReelComposition) et la fonction generer-aides (action « retouche »).
//
// Exemple avec Léa : elle appuie sur le micro et dit « mets le texte plus gros et enlève le ralenti à la fin ».
// Gemini reçoit ses réglages actuels et la phrase, et renvoie :
//   { reglages: { texte: "grand", ..., plans: [{ numero: 3, vitesse: 1 }] }, reponse: "Texte agrandi, ralenti retiré." }

import type { Effet } from "./aides.ts";
import { normaliserCoupes, type Coupes } from "./coupes.ts";

export const TAILLES = ["petit", "moyen", "grand"] as const;
export const STYLES_TEXTE = ["capcut", "bulle", "minimal"] as const;
export const TRANSITIONS = ["douces", "rapides", "aucune"] as const;
export const ETALONNAGES = ["naturel", "chaud", "froid", "punchy", "noir_et_blanc"] as const;
// Les effets de lumière (halo, reflets, vignette, grain) posés sur le Reel
export const LUMIERES = ["aucune", "douce", "forte"] as const;
// Le style de montage, choisi selon la niche (comme les monteurs des comptes qui marchent)
export const STYLES_MONTAGE = ["dynamique", "emotion", "elegant", "fun"] as const;
export type StyleMontage = typeof STYLES_MONTAGE[number];

export interface ReglagePlan {
  numero: number;
  texte_ecran?: string | null; // null : pas de texte sur ce plan
  duree_s?: number;
  vitesse?: number;            // 0.5 = ralenti, 1 = normal, 1.5 = accéléré
  retire?: boolean;            // plan enlevé du montage
}

export interface Reglages {
  texte: typeof TAILLES[number];
  style_texte: typeof STYLES_TEXTE[number];
  couleur: string;             // couleur des mots forts (chiffres, dernier mot), en #rrggbb
  transitions: typeof TRANSITIONS[number];
  etalonnage: typeof ETALONNAGES[number];
  lumiere: typeof LUMIERES[number]; // effets de lumière
  fin: boolean;                // la fin à la marque (non par défaut : on monte juste les plans)
  son_video: number;           // volume du son des clips, 0 à 100
  style?: StyleMontage;        // absent : choisi d'après la niche
  plans: ReglagePlan[];
  coupes?: Coupes;             // une prise découpée par exercice (voir coupes.ts)
}

export const REGLAGES_DEFAUT: Reglages = {
  texte: "moyen", style_texte: "capcut", couleur: "#7FD3C8", transitions: "douces",
  etalonnage: "punchy", lumiere: "douce", fin: false, son_video: 100, plans: [],
};

const choix = <T extends string>(x: unknown, vals: readonly T[], d: T): T => ((vals as readonly string[]).includes(x as string) ? (x as T) : d);
const borne = (x: unknown, min: number, max: number): number | undefined => {
  const n = typeof x === "number" ? x : parseFloat(String(x));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};

export function normaliserReglages(brut: unknown): Reglages {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const plans = (Array.isArray(o.plans) ? o.plans : []).map((p) => {
    const q = (p ?? {}) as Record<string, unknown>;
    const numero = Math.round(Number(q.numero));
    if (!Number.isFinite(numero) || numero < 1) return null;
    const r: ReglagePlan = { numero };
    if ("texte_ecran" in q) r.texte_ecran = typeof q.texte_ecran === "string" && q.texte_ecran.trim() ? q.texte_ecran.trim().slice(0, 60) : null;
    const d = borne(q.duree_s, 0.5, 40); if (d !== undefined) r.duree_s = d;
    const v = borne(q.vitesse, 0.25, 2); if (v !== undefined) r.vitesse = v;
    if (q.retire === true) r.retire = true;
    return r;
  }).filter((p): p is ReglagePlan => p !== null);
  const coupes = normaliserCoupes(o.coupes);
  const couleur = typeof o.couleur === "string" && /^#[0-9a-f]{6}$/i.test(o.couleur) ? o.couleur : REGLAGES_DEFAUT.couleur;
  return {
    texte: choix(o.texte, TAILLES, REGLAGES_DEFAUT.texte),
    style_texte: choix(o.style_texte, STYLES_TEXTE, REGLAGES_DEFAUT.style_texte),
    couleur,
    transitions: choix(o.transitions, TRANSITIONS, REGLAGES_DEFAUT.transitions),
    etalonnage: choix(o.etalonnage, ETALONNAGES, REGLAGES_DEFAUT.etalonnage),
    lumiere: choix(o.lumiere, LUMIERES, REGLAGES_DEFAUT.lumiere),
    fin: o.fin === true,
    son_video: Math.round(borne(o.son_video, 0, 100) ?? REGLAGES_DEFAUT.son_video),
    ...((STYLES_MONTAGE as readonly string[]).includes(o.style as string) ? { style: o.style as StyleMontage } : {}),
    plans,
    ...(coupes ? { coupes } : {}),
  };
}

// Applique les réglages par plan à la liste des plans du montage
export function appliquerReglages<P extends { texte_ecran: string | null; duree_s: number; vitesse?: number; effets?: Effet[] }>(
  plans: P[], r: Reglages,
): P[] {
  return plans.flatMap((p, i) => {
    const q = r.plans.find((x) => x.numero === i + 1);
    if (!q) return [p];
    if (q.retire) return [];
    // Un texte posé en cours de prise (effet) : on le change là où il est, on ne l'affiche pas en plus au début
    const texteEnCours = q.texte_ecran !== undefined && p.effets?.some((e) => e.type === "texte");
    return [{
      ...p,
      ...(texteEnCours
        ? { effets: p.effets!.flatMap((e) => (e.type !== "texte" ? [e] : q.texte_ecran ? [{ ...e, texte: q.texte_ecran }] : [])) }
        : q.texte_ecran !== undefined ? { texte_ecran: q.texte_ecran } : {}),
      ...(q.duree_s !== undefined ? { duree_s: q.duree_s } : {}),
      ...(q.vitesse !== undefined ? { vitesse: q.vitesse } : {}),
    }];
  });
}

// ---------- Retouche à la voix ----------

export const SCHEMA_RETOUCHE = {
  type: "object",
  properties: {
    reglages: {
      type: "object",
      properties: {
        texte: { type: "string", enum: [...TAILLES] },
        style_texte: { type: "string", enum: [...STYLES_TEXTE] },
        couleur: { type: "string" },
        transitions: { type: "string", enum: [...TRANSITIONS] },
        etalonnage: { type: "string", enum: [...ETALONNAGES] },
        lumiere: { type: "string", enum: [...LUMIERES] },
        fin: { type: "boolean" },
        son_video: { type: "integer" },
        plans: {
          type: "array",
          items: {
            type: "object",
            properties: {
              numero: { type: "integer" },
              texte_ecran: { type: ["string", "null"] },
              duree_s: { type: "number" },
              vitesse: { type: "number" },
              retire: { type: "boolean" },
            },
            required: ["numero"],
          },
        },
      },
      required: ["texte", "style_texte", "couleur", "transitions", "etalonnage", "lumiere", "fin", "son_video", "plans"],
    },
    musique: { type: ["string", "null"] },
    reponse: { type: "string" },
  },
  required: ["reglages", "musique", "reponse"],
};

export interface PlanPourRetouche {
  numero: number;
  action: string;
  texte_ecran: string | null;
  duree_s: number;
  vitesse?: number;
}

export function construirePromptRetouche(consigne: string, reglages: Reglages, plans: PlanPourRetouche[], musique: string | null): string {
  return [
    "Tu es monteur vidéo pour des Reels Instagram. Une créatrice regarde le montage automatique de son Reel et te dit ce qu'elle veut changer, à l'oral.",
    "Traduis sa demande en nouveaux réglages. Change UNIQUEMENT ce qu'elle demande, garde tout le reste à l'identique.",
    "",
    `## Sa demande (dictée, peut contenir des fautes) : « ${consigne.slice(0, 500)} »`,
    "",
    "## Les plans du Reel, dans l'ordre",
    ...plans.map((p) => `- Plan ${p.numero} : ${p.action} | texte à l'écran : ${p.texte_ecran ? `« ${p.texte_ecran} »` : "aucun"} | ${p.duree_s} s${p.vitesse && p.vitesse !== 1 ? ` | vitesse ${p.vitesse}` : ""}`),
    "",
    "## Les réglages actuels (JSON)",
    JSON.stringify(reglages),
    `Musique actuelle : ${musique ?? "aucune"}`,
    "",
    "## Ce que veulent dire les réglages",
    "- texte : taille des textes à l'écran (petit, moyen, grand). style_texte : capcut (gros mots blancs cernés), bulle (mots dans des bulles blanches), minimal (texte fin et discret).",
    "- couleur : couleur des mots mis en avant, en #rrggbb (rose #FF5FA2, jaune #FFD23F, vert d'eau #7FD3C8, rouge #FF4D4D, orange #FF9F1C, bleu #4DA3FF, blanc #FFFFFF).",
    "- transitions : douces (fondu fluide avec léger zoom, par défaut), rapides (glissés plus vifs), aucune (coupe sèche).",
    "- etalonnage : naturel, chaud (tons dorés), froid, punchy (par défaut : les couleurs du style de la niche), noir_et_blanc.",
    "- lumiere : effets de lumière (halo, reflets, vignette). aucune (image brute), douce (par défaut), forte (plus visible, ambiance cinéma).",
    "- fin : afficher ou non une image de fin aux couleurs de la marque (false par défaut, à mettre à true seulement si on la demande). son_video : volume du son des clips, 0 à 100 (0 = muet, pour ne garder que la musique).",
    "- plans : un élément par plan modifié, avec seulement les champs changés. texte_ecran (6 mots max, null pour l'enlever), duree_s (0.5 à 40), vitesse (0.5 = ralenti, 1 = normal, 1.5 = accéléré), retire: true pour enlever le plan. Garde les éléments déjà présents dans les réglages actuels, sauf si elle demande de les annuler.",
    "- musique : si elle veut une autre musique ou un autre son, écris 2 à 4 mots-clés pour la chercher dans les sons Instagram (ex. « rap motivation », « son tendance gym »). Sinon null.",
    "- reponse : une phrase courte au tutoiement qui dit ce que tu as changé (ex. « Texte agrandi et ralenti enlevé sur le dernier plan. »). Si la demande n'est pas faisable, dis-le simplement.",
  ].join("\n");
}

export function normaliserRetouche(brut: unknown): { reglages: Reglages; musique: string | null; reponse: string } {
  const o = (brut ?? {}) as Record<string, unknown>;
  const musique = typeof o.musique === "string" && o.musique.trim() ? o.musique.trim().slice(0, 60) : null;
  const reponse = typeof o.reponse === "string" && o.reponse.trim() ? o.reponse.trim() : "C'est fait.";
  return { reglages: normaliserReglages(o.reglages), musique, reponse };
}

// ---------- Caler le montage sur la musique ----------
// Exemple avec Léa : elle choisit un son à 120 BPM (un temps toutes les 0,5 s). Ses plans de 2,3 s et 1,8 s
// deviennent 2,5 s et 2 s : chaque coupe tombe pile sur un temps, comme dans un montage pro.

export interface Rythme {
  periode: number; // secondes entre deux temps
  phase: number;   // moment du premier temps, en secondes
}

// Trouve le tempo à partir d'une courbe d'« attaques » (hausses d'énergie), une valeur tous les `pas` secondes
export function estimerTempo(attaques: number[], pas: number): Rythme | null {
  if (attaques.length < 50 || pas <= 0) return null;
  const moyenne = attaques.reduce((a, b) => a + b, 0) / attaques.length;
  const x = attaques.map((v) => Math.max(0, v - moyenne));
  let meilleur = { lag: 0, score: 0 };
  const lagMin = Math.round(0.33 / pas), lagMax = Math.round(1.0 / pas); // de 60 à 180 BPM
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0;
    for (let i = 0; i + lag < x.length; i++) s += x[i] * x[i + lag];
    s /= x.length - lag;
    if (s > meilleur.score) meilleur = { lag, score: s };
  }
  if (!meilleur.lag || meilleur.score <= 0) return null;
  // La phase : le décalage où les temps tombent sur le plus d'attaques
  let phase = { k: 0, score: -1 };
  for (let k = 0; k < meilleur.lag; k++) {
    let s = 0;
    for (let i = k; i < x.length; i += meilleur.lag) s += x[i];
    if (s > phase.score) phase = { k, score: s };
  }
  return { periode: meilleur.lag * pas, phase: phase.k * pas };
}

// Déplace chaque coupe sur le temps le plus proche (au moins un temps et 0,6 s par plan)
export function calerSurTemps(durees: number[], r: Rythme): number[] {
  if (!durees.length || !(r.periode > 0.2)) return durees;
  const pasMin = Math.max(1, Math.ceil(0.6 / r.periode));
  const temps = (t: number) => Math.max(0, Math.round((t - r.phase) / r.periode));
  const resultat: number[] = [];
  let fin = 0, debutBeat = 0, cumul = 0;
  durees.forEach((d) => {
    cumul += d;
    let beat = temps(cumul);
    if (beat - debutBeat < pasMin) beat = debutBeat + pasMin;
    const t = r.phase + beat * r.periode;
    resultat.push(Math.round((t - fin) * 100) / 100);
    fin = t; debutBeat = beat;
  });
  return resultat;
}

// ---------- Le style de montage selon la niche ----------
// Exemple : Maïmouna vend des bijoux personnalisés (cadeau pour maman, souvenirs) : style « emotion »,
// fondus lumineux et zooms lents. magwear (sport en couple) : style « dynamique », coupes nettes sur le temps,
// zooms et coups de fouet. Le monteur garde un fil : le même type de geste revient, il ne change pas à chaque coupe.

const MOTS_STYLE: [StyleMontage, RegExp][] = [
  ["emotion", /bijou|cadeau|maman|m[èe]re|famille|souvenir|mariage|naissance|b[ée]b[ée]|amour|couple|personnalis|grav|fleur|d[ée]co|bougie|papeterie|photo/i],
  ["dynamique", /sport|fitness|gym|hyrox|run|course|crossfit|muscu|danse|street|sneaker|auto|moto|foot|basket|boxe|training/i],
  ["elegant", /luxe|mode|fashion|beaut|maquill|skin|cosm[ée]t|parfum|montre|architect|immobilier|design|haute/i],
  ["fun", /humour|food|cuisine|resto|p[âa]tiss|caf[ée]|jeu|kids|enfant|animal|chien|chat|voyage/i],
];

export function styleDeNiche(texte: string | null | undefined): StyleMontage {
  const t = texte ?? "";
  // Le premier style qui a le plus de mots trouvés
  let meilleur: { s: StyleMontage; n: number } = { s: "dynamique", n: 0 };
  for (const [s, re] of MOTS_STYLE) {
    const n = (t.match(new RegExp(re.source, "gi")) ?? []).length;
    if (n > meilleur.n) meilleur = { s, n };
  }
  return meilleur.s;
}

export type TypeTransition = "coupe" | "zoom" | "fouet" | "flash" | "fondu_lumiere" | "zoom_doux" | "glisse" | "rebond";

export interface StyleDetail {
  motif: TypeTransition[];   // répété au fil des coupes
  images: Partial<Record<TypeTransition, number>>; // durée de chaque transition (images à 30 i/s)
  poussee: number;           // zoom lent pendant chaque plan (1.06 = +6 %)
  punch: boolean;            // petit zoom d'entrée à chaque plan
  lumiere: boolean;          // voile chaud et doux sur tout le Reel
  image: ImageDetail;        // couleurs et lumière, voir « La lumière »
}

export interface ImageDetail {
  contraste: number;                     // courbe en S : 0 = rien, 1 = très marqué
  saturation: number;
  ombres: [number, number, number];      // teinte ajoutée aux zones sombres (rouge, vert, bleu)
  clairs: [number, number, number];      // teinte ajoutée aux zones claires
  halo: number;                          // les zones claires diffusent (0 à 1)
  reflet: number;                        // reflet de lumière qui traverse l'image (0 à 1)
  teinte_reflet: string;                 // « r,v,b » du reflet
  vignette: number;                      // bords assombris (0 à 1)
  grain: number;                         // grain de pellicule (0 à 1)
}

export const STYLES: Record<StyleMontage, StyleDetail> = {
  dynamique: { motif: ["zoom", "coupe", "fouet", "coupe", "flash"], images: { zoom: 7, fouet: 8, flash: 6, coupe: 0 }, poussee: 1.05, punch: true, lumiere: false,
    image: { contraste: 0.5, saturation: 1.12, ombres: [-0.015, 0.004, 0.022], clairs: [0.018, 0.006, -0.014], halo: 0.16, reflet: 0.22, teinte_reflet: "120,190,255", vignette: 0.34, grain: 0.05 } },
  emotion: { motif: ["fondu_lumiere", "zoom_doux", "fondu_lumiere", "coupe"], images: { fondu_lumiere: 18, zoom_doux: 14, coupe: 0 }, poussee: 1.09, punch: false, lumiere: true,
    image: { contraste: 0.24, saturation: 1.04, ombres: [0.018, 0.006, 0.004], clairs: [0.03, 0.012, -0.022], halo: 0.34, reflet: 0.42, teinte_reflet: "255,176,104", vignette: 0.26, grain: 0.07 } },
  elegant: { motif: ["coupe", "glisse", "coupe", "zoom_doux"], images: { glisse: 12, zoom_doux: 12, coupe: 0 }, poussee: 1.04, punch: false, lumiere: false,
    image: { contraste: 0.36, saturation: 0.94, ombres: [0.004, 0.006, 0.014], clairs: [0.014, 0.01, 0], halo: 0.24, reflet: 0.2, teinte_reflet: "255,232,206", vignette: 0.3, grain: 0.06 } },
  fun: { motif: ["rebond", "fouet", "coupe", "flash"], images: { rebond: 9, fouet: 8, flash: 6, coupe: 0 }, poussee: 1.03, punch: true, lumiere: false,
    image: { contraste: 0.34, saturation: 1.2, ombres: [0.006, 0, 0.01], clairs: [0.014, 0.01, -0.006], halo: 0.14, reflet: 0.2, teinte_reflet: "255,206,120", vignette: 0.14, grain: 0 } },
};

// Les transitions entre les plans : le motif du style, l'accroche toujours en coupe nette (on garde l'énergie)
export function transitionsDuStyle(style: StyleMontage, nbPlans: number): { type: TypeTransition; images: number }[] {
  const d = STYLES[style];
  return Array.from({ length: Math.max(0, nbPlans - 1) }, (_, i) => {
    const type = d.motif[i % d.motif.length];
    return { type, images: type === "coupe" ? 0 : d.images[type] ?? 10 };
  });
}

// ---------- La lumière ----------
// Deux étapes, comme un étalonneur :
//   1. Corriger : chaque clip est mesuré (trop sombre ? trop jaune ?) et ramené à une image propre.
//      Les plans filmés à des moments différents se ressemblent enfin.
//   2. Donner le style : la courbe et les teintes de la niche (voir STYLES, champ « image »).
// Exemple avec Léa : son plan de bougies filmé le soir est sombre et jaune. Il est éclairci et le jaune est
// adouci, puis le style « emotion » ajoute des clairs dorés et un halo.

export interface Correction {
  noir: number;                       // niveau qui devient noir (0 à 0,08)
  blanc: number;                      // niveau qui devient blanc (0,75 à 1)
  gamma: number;                      // plus petit que 1 : éclaircit les tons moyens
  gains: [number, number, number];    // balance des blancs (rouge, vert, bleu)
}
export const CORRECTION_NEUTRE: Correction = { noir: 0, blanc: 1, gamma: 1, gains: [1, 1, 1] };

const entre = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

// Mesure des pixels (rouge, vert, bleu, opacité à la suite) et propose une correction prudente
export function mesurerLumiere(pixels: ArrayLike<number>): Correction {
  const histo = new Array<number>(256).fill(0);
  const somme = [0, 0, 0];
  let n = 0, gris = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const r = pixels[i], v = pixels[i + 1], b = pixels[i + 2];
    histo[Math.min(255, Math.round(0.2126 * r + 0.7152 * v + 0.0722 * b))]++;
    n++;
    // Balance des blancs : seulement les pixels presque gris (un pull rouge ne doit pas fausser la mesure)
    const max = Math.max(r, v, b), min = Math.min(r, v, b);
    if (max > 50 && max < 245 && (max - min) / max < 0.28) { somme[0] += r; somme[1] += v; somme[2] += b; gris++; }
  }
  if (!n) return CORRECTION_NEUTRE;
  const centile = (c: number) => {
    let cumul = 0;
    for (let i = 0; i < 256; i++) { cumul += histo[i]; if (cumul >= n * c) return i / 255; }
    return 1;
  };
  const noir = entre(centile(0.01), 0, 0.08);
  // On n'étire les clairs qu'à moitié : sinon une image déjà lumineuse ressort brûlée
  const haut = centile(0.99);
  const blanc = entre(haut + (1 - haut) * 0.5, 0.8, 1);
  const milieu = entre((centile(0.5) - noir) / (blanc - noir), 0.02, 0.98);
  // Les tons moyens vont vers 0,42, mais à moitié seulement : une scène de nuit reste une scène de nuit
  const cible = milieu + (0.42 - milieu) * 0.5;
  const gamma = entre(Math.log(cible) / Math.log(milieu), 0.68, 1.15);
  let gains: Correction["gains"] = [1, 1, 1];
  if (gris > n * 0.08) {
    const moyenne = (somme[0] + somme[1] + somme[2]) / 3;
    gains = somme.map((x) => entre(1 + (moyenne / x - 1) * 0.6, 0.92, 1.08)) as Correction["gains"];
  }
  const arrondi = (x: number) => Math.round(x * 1000) / 1000;
  return { noir: arrondi(noir), blanc: arrondi(blanc), gamma: arrondi(gamma), gains: gains.map(arrondi) as Correction["gains"] };
}

// La courbe finale (correction, puis style) : 33 points par couleur, pour le filtre de l'image
export function courbesImage(c: Correction, d: Pick<ImageDetail, "contraste" | "ombres" | "clairs"> | null): [number[], number[], number[]] {
  return [0, 1, 2].map((canal) => Array.from({ length: 33 }, (_, i) => {
    let x = entre(((i / 32) * c.gains[canal] - c.noir) / (c.blanc - c.noir), 0, 1);
    x = Math.pow(x, c.gamma);
    if (d) {
      const s = x * x * (3 - 2 * x); // courbe en S : ombres plus denses, clairs plus lumineux
      x += (s - x) * d.contraste;
      x += d.ombres[canal] * (1 - x) ** 2 * Math.min(1, x * 8 + 0.4) + d.clairs[canal] * x * x * Math.min(1, (1 - x) * 8);
    }
    return Math.round(entre(x, 0, 1) * 1000) / 1000;
  })) as [number[], number[], number[]];
}

// ---------- Une prise, des effets ----------
// La créatrice filme une seule fois. Ici, on coupe la prise en morceaux qui se suivent : normal, zoomé sur elle,
// normal, zoomé sur lui, figé en noir et blanc... À l'écran, ça donne un Reel monté ; au tournage, un seul plan fixe.

export interface Morceau {
  prise: true;                // morceau d'une même prise : coupe nette, sans zoom lent ni changement de lumière
  debut_s: number;            // où le morceau commence dans le clip
  duree_s: number;
  texte_ecran: string | null;
  texte_pose: boolean;        // le texte était déjà là dans le morceau d'avant : il ne se ré-anime pas
  recadrage: { x: number; y: number; force: number } | null;
  fige: boolean;
  noir_et_blanc: boolean;
}

// La prise est-elle trop courte pour rester calée sur le son de l'original ? Oui si elle fait moins de 60 % de l'original
// et s'arrête avant le dernier effet. Juste un peu courte (ex. 20 s sur 30), on garde le calage : le Reel s'arrête avec elle.
export function priseTropCourte(plan: { duree_s: number; vitesse?: number; debut_s?: number; effets?: Effet[] }, dureeClip?: number | null): boolean {
  if (!dureeClip || !plan.effets?.length) return false;
  const filme = (dureeClip - (plan.debut_s ?? 0) - 0.05) / (plan.vitesse ?? 1);
  return filme < plan.duree_s * 0.6 && filme < Math.max(...plan.effets.map((e) => e.debut_s)) + 0.2;
}

export function decouperPrise<P extends { texte_ecran: string | null; duree_s: number; vitesse?: number; debut_s?: number; effets?: Effet[] }>(
  plan: P, dureeClip?: number | null, rythme?: Rythme | null, surLeSon = false,
): (P | (Omit<P, keyof Morceau> & Morceau))[] {
  const effets = plan.effets ?? [];
  if (!effets.length) return [plan];
  const vitesse = plan.vitesse ?? 1, depart = plan.debut_s ?? 0;
  // Jouée sur le son de l'original, mais trop courte pour atteindre le dernier effet (ex. 8 s filmées sur 31) :
  // posés à leur seconde d'origine, les effets tomberaient après la fin et le Reel sortirait sans une seule coupe.
  // On préfère alors tout resserrer, même si les coupes ne tombent plus pile sur la musique.
  const synchro = surLeSon && !priseTropCourte(plan, dureeClip);
  const gele = effets.filter((e) => e.type === "arret").reduce((s, e) => s + e.fin_s - e.debut_s, 0);
  // Sa prise est plus courte que l'original : tout se resserre dans la même proportion
  const filme = Math.max(0.5, plan.duree_s - gele) * vitesse;
  // synchro : la scène a été jouée sur le son de l'original. On ne resserre rien et on ne décale rien :
  // à la seconde 22 du Reel, on voit la seconde 22 de la scène. Si la prise est trop courte, le Reel s'arrête avec elle.
  const ratio = synchro ? 1 : dureeClip && dureeClip - depart > 0.5 ? Math.min(1, (dureeClip - depart - 0.05) / filme) : 1;
  // Avec une musique : les effets tombent sur un temps
  const caler = (t: number) => {
    const u = t * ratio;
    return rythme && rythme.periode > 0.2 && u > 0.1 ? Math.max(0, rythme.phase + Math.round((u - rythme.phase) / rythme.periode) * rythme.periode) : u;
  };
  const fin = synchro && dureeClip && dureeClip - depart > 0.5 ? Math.min(plan.duree_s, (dureeClip - depart - 0.05) / vitesse) : plan.duree_s * ratio;
  const cales = effets.map((e) => ({ ...e, debut_s: Math.min(fin, caler(e.debut_s)), fin_s: e.fin_s >= plan.duree_s - 0.2 ? fin : Math.min(fin, caler(e.fin_s)) }))
    .filter((e) => e.fin_s - e.debut_s >= 0.2);
  const bornes = [0, ...cales.flatMap((e) => [e.debut_s, e.fin_s]), fin].sort((a, b) => a - b)
    .filter((t, i, l) => i === 0 || t - l[i - 1] > 0.001);
  // Deux bornes presque au même endroit : une seule coupe (sinon une image clignote)
  const nettes = bornes.reduce<number[]>((l, t) => (l.length && t - l[l.length - 1] < 0.2 ? l : [...l, t]), []);
  nettes[nettes.length - 1] = fin;
  const avecTextes = cales.some((e) => e.type === "texte");
  let clip = depart, texteAvant: string | null = null;
  return nettes.slice(0, -1).map((a, i) => {
    const b = nettes[i + 1], milieu = (a + b) / 2;
    const actif = (type: Effet["type"]) => cales.filter((e) => e.type === type && e.debut_s <= milieu && e.fin_s > milieu).pop();
    const zoom = actif("zoom"), arret = actif("arret");
    const texte: string | null = avecTextes ? actif("texte")?.texte ?? null : plan.texte_ecran;
    const morceau = {
      ...plan, prise: true as const, effets: undefined, debut_s: Math.round(clip * 1000) / 1000, duree_s: Math.round((b - a) * 1000) / 1000,
      texte_ecran: texte, texte_pose: texte !== null && texte === texteAvant,
      recadrage: zoom ? { x: zoom.x, y: zoom.y, force: zoom.force } : null, fige: !!arret, noir_et_blanc: !!arret?.noir_et_blanc,
    };
    if (!arret || synchro) clip += (b - a) * vitesse;
    texteAvant = texte;
    return morceau;
  });
}

// ---------- Jouer la scène sur le son de l'original ----------
// Exemple avec le champagne : la musique s'arrête à chaque raté, puis repart. Léa la lance fort sur un 2e téléphone et
// joue la scène dessus. Son micro l'enregistre : on retrouve à quel moment de sa prise la musique démarre, et tout tombe juste.

export const PAS_SON = 0.02; // une mesure toutes les 20 ms

// L'énergie du son dans trois bandes (graves, médiums, aigus), une valeur toutes les 20 ms
export function enveloppes(son: ArrayLike<number>, taux: number): number[][] {
  const fenetre = Math.round(taux * PAS_SON), n = Math.floor(son.length / fenetre);
  const a = Math.exp((-2 * Math.PI * 250) / taux), b = Math.exp((-2 * Math.PI * 2000) / taux);
  const bandes: number[][] = [[], [], []];
  let bas = 0, moyen = 0;
  for (let i = 0; i < n; i++) {
    const e = [0, 0, 0];
    for (let j = i * fenetre; j < (i + 1) * fenetre; j++) {
      bas = a * bas + (1 - a) * son[j];
      moyen = b * moyen + (1 - b) * son[j];
      e[0] += bas * bas; e[1] += (moyen - bas) ** 2; e[2] += (son[j] - moyen) ** 2;
    }
    e.forEach((x, k) => bandes[k].push(Math.sqrt(x / fenetre)));
  }
  return bandes;
}

// Les moments où la musique s'arrête (au moins 0,5 s), en secondes
export function silences(bandes: number[][]): { debut_s: number; fin_s: number }[] {
  const n = bandes[0].length, large = Math.round(0.1 / PAS_SON);
  const fort = Array.from({ length: n }, (_, i) => Math.hypot(...bandes.map((x) => x[i])));
  const lisse = fort.map((_, i) => { const l = fort.slice(Math.max(0, i - large), i + large + 1); return l.reduce((x, y) => x + y, 0) / l.length; });
  const seuil = 0.35 * ([...lisse].sort((x, y) => x - y)[Math.floor(n * 0.6)] ?? 0);
  const trous: { debut_s: number; fin_s: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (lisse[i] >= seuil) continue;
    let j = i;
    while (j < n && lisse[j] < seuil) j++;
    const avant = trous[trous.length - 1];
    if (avant && i * PAS_SON - avant.fin_s < 0.5) avant.fin_s = j * PAS_SON; else trous.push({ debut_s: i * PAS_SON, fin_s: j * PAS_SON });
    i = j;
  }
  return trous.filter((t) => t.fin_s - t.debut_s >= 0.5 && t.debut_s > 0.3 && t.fin_s < n * PAS_SON - 0.3)
    .map((t) => ({ debut_s: Math.round(t.debut_s * 10) / 10, fin_s: Math.round(t.fin_s * 10) / 10 }));
}

// À quel moment du clip l'original commence-t-il ? null si on ne le reconnaît pas (musique pas lancée, ou trop faible)
export function trouverDecalage(clip: number[][], original: number[][]): number | null {
  // Les variations comptent, pas le volume : le micro d'un téléphone n'entend pas comme le fichier d'origine
  const variations = (b: number[]) => {
    const l = b.map((x) => Math.log(x + 1e-4));
    const v = l.map((x, i) => Math.max(-1.5, Math.min(1.5, x - l[Math.max(0, i - 3)])));
    const m = v.reduce((x, y) => x + y, 0) / v.length;
    return v.map((x) => x - m);
  };
  const c = clip.map(variations), o = original.map(variations);
  const nc = c[0].length, no = o[0].length, minimum = Math.min(no, Math.max(Math.round(5 / PAS_SON), Math.round(no * 0.6)));
  // minimum : la prise doit contenir au moins 60 % de la musique. Sur un petit bout, le hasard peut ressembler à un bon calage
  const scores: number[] = [];
  for (let d = 0; d + minimum <= nc; d++) {
    const n = Math.min(no, nc - d);
    let total = 0;
    for (let k = 0; k < c.length; k++) {
      let xy = 0, xx = 0, yy = 0;
      for (let i = 0; i < n; i++) { const x = c[k][d + i], y = o[k][i]; xy += x * y; xx += x * x; yy += y * y; }
      total += xy / Math.sqrt(xx * yy + 1e-9);
    }
    scores.push(total / c.length);
  }
  if (!scores.length) return null;
  const meilleur = scores.reduce((m, x, i) => (x > scores[m] ? i : m), 0);
  // Le bon calage doit être net, et meilleur que tous les autres (une musique se répète) : sinon on préfère ne rien affirmer
  const second = scores.reduce((m, x, i) => (Math.abs(i - meilleur) * PAS_SON > 0.15 && x > m ? x : m), -1);
  return scores[meilleur] > 0.2 && scores[meilleur] - second > 0.04 ? Math.round(meilleur * PAS_SON * 100) / 100 : null;
}
