// Les réglages du montage automatique (colonne post.montage), et la retouche à la voix avec Gemini.
// Partagé par l'app (ReelComposition) et la fonction generer-aides (action « retouche »).
//
// Exemple avec Léa : elle appuie sur le micro et dit « mets le texte plus gros et enlève le ralenti à la fin ».
// Gemini reçoit ses réglages actuels et la phrase, et renvoie :
//   { reglages: { texte: "grand", ..., plans: [{ numero: 3, vitesse: 1 }] }, reponse: "Texte agrandi, ralenti retiré." }

export const TAILLES = ["petit", "moyen", "grand"] as const;
export const STYLES_TEXTE = ["capcut", "bulle", "minimal"] as const;
export const TRANSITIONS = ["douces", "rapides", "aucune"] as const;
export const ETALONNAGES = ["naturel", "chaud", "froid", "punchy", "noir_et_blanc"] as const;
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
  fin: boolean;                // la fin à la marque (non par défaut : on monte juste les plans)
  son_video: number;           // volume du son des clips, 0 à 100
  style?: StyleMontage;        // absent : choisi d'après la niche
  plans: ReglagePlan[];
}

export const REGLAGES_DEFAUT: Reglages = {
  texte: "moyen", style_texte: "capcut", couleur: "#7FD3C8", transitions: "douces",
  etalonnage: "punchy", fin: false, son_video: 100, plans: [],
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
    const d = borne(q.duree_s, 0.5, 15); if (d !== undefined) r.duree_s = d;
    const v = borne(q.vitesse, 0.25, 2); if (v !== undefined) r.vitesse = v;
    if (q.retire === true) r.retire = true;
    return r;
  }).filter((p): p is ReglagePlan => p !== null);
  const couleur = typeof o.couleur === "string" && /^#[0-9a-f]{6}$/i.test(o.couleur) ? o.couleur : REGLAGES_DEFAUT.couleur;
  return {
    texte: choix(o.texte, TAILLES, REGLAGES_DEFAUT.texte),
    style_texte: choix(o.style_texte, STYLES_TEXTE, REGLAGES_DEFAUT.style_texte),
    couleur,
    transitions: choix(o.transitions, TRANSITIONS, REGLAGES_DEFAUT.transitions),
    etalonnage: choix(o.etalonnage, ETALONNAGES, REGLAGES_DEFAUT.etalonnage),
    fin: o.fin === true,
    son_video: Math.round(borne(o.son_video, 0, 100) ?? REGLAGES_DEFAUT.son_video),
    ...((STYLES_MONTAGE as readonly string[]).includes(o.style as string) ? { style: o.style as StyleMontage } : {}),
    plans,
  };
}

// Applique les réglages par plan à la liste des plans du montage
export function appliquerReglages<P extends { texte_ecran: string | null; duree_s: number; vitesse?: number }>(
  plans: P[], r: Reglages,
): P[] {
  return plans.flatMap((p, i) => {
    const q = r.plans.find((x) => x.numero === i + 1);
    if (!q) return [p];
    if (q.retire) return [];
    return [{
      ...p,
      ...(q.texte_ecran !== undefined ? { texte_ecran: q.texte_ecran } : {}),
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
      required: ["texte", "style_texte", "couleur", "transitions", "etalonnage", "fin", "son_video", "plans"],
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
    "- etalonnage : naturel, chaud (tons dorés), froid, punchy (contrasté et saturé), noir_et_blanc.",
    "- fin : afficher ou non une image de fin aux couleurs de la marque (false par défaut, à mettre à true seulement si on la demande). son_video : volume du son des clips, 0 à 100 (0 = muet, pour ne garder que la musique).",
    "- plans : un élément par plan modifié, avec seulement les champs changés. texte_ecran (6 mots max, null pour l'enlever), duree_s (0.5 à 15), vitesse (0.5 = ralenti, 1 = normal, 1.5 = accéléré), retire: true pour enlever le plan. Garde les éléments déjà présents dans les réglages actuels, sauf si elle demande de les annuler.",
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
}

export const STYLES: Record<StyleMontage, StyleDetail> = {
  dynamique: { motif: ["zoom", "coupe", "fouet", "coupe", "flash"], images: { zoom: 7, fouet: 8, flash: 6, coupe: 0 }, poussee: 1.05, punch: true, lumiere: false },
  emotion: { motif: ["fondu_lumiere", "zoom_doux", "fondu_lumiere", "coupe"], images: { fondu_lumiere: 18, zoom_doux: 14, coupe: 0 }, poussee: 1.09, punch: false, lumiere: true },
  elegant: { motif: ["coupe", "glisse", "coupe", "zoom_doux"], images: { glisse: 12, zoom_doux: 12, coupe: 0 }, poussee: 1.04, punch: false, lumiere: false },
  fun: { motif: ["rebond", "fouet", "coupe", "flash"], images: { rebond: 9, fouet: 8, flash: 6, coupe: 0 }, poussee: 1.03, punch: true, lumiere: false },
};

// Les transitions entre les plans : le motif du style, l'accroche toujours en coupe nette (on garde l'énergie)
export function transitionsDuStyle(style: StyleMontage, nbPlans: number): { type: TypeTransition; images: number }[] {
  const d = STYLES[style];
  return Array.from({ length: Math.max(0, nbPlans - 1) }, (_, i) => {
    const type = d.motif[i % d.motif.length];
    return { type, images: type === "coupe" ? 0 : d.images[type] ?? 10 };
  });
}
