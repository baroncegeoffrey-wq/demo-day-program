// Une seule prise, plusieurs exercices : où couper ?
//
// Exemple : Geoffrey filme 40 s d'une traite : squats, il se replace, burpees, il boit, fentes.
// Gemini regarde SA vidéo et rend 3 passages (squats 1 à 11 s, burpees 14 à 25 s, fentes 29 à 39 s).
// Le montage enlève les temps morts et enchaîne les 3 passages : une coupe à chaque changement d'exercice.
// Sans réponse de Gemini, la créatrice coupe elle-même (« Couper ici »), avec les mêmes passages.

export interface Passage {
  debut_s: number;
  fin_s: number;
  nom: string;     // « Squats »
  garde: boolean;  // false : enlevé du Reel
}

export interface Coupes {
  clip: string;         // l'id du média découpé : si elle refilme, on recommence
  passages: Passage[];  // moins de 2 passages : rien à couper
}

export const PASSAGE_MIN = 0.8;
const PASSAGES_MAX = 12;
const arrondi = (x: number) => Math.round(x * 100) / 100;

export const SCHEMA_COUPES = {
  type: "object",
  properties: {
    passages: {
      type: "array",
      items: {
        type: "object",
        properties: { debut_s: { type: "number" }, fin_s: { type: "number" }, nom: { type: "string" } },
        required: ["debut_s", "fin_s", "nom"],
      },
    },
  },
  required: ["passages"],
};

export function construirePromptCoupes(duree: number | null): string {
  return [
    "Tu es monteur vidéo. Cette vidéo a été filmée d'une seule traite, sans couper. Repère les moments où la personne change d'exercice, d'action ou d'activité.",
    "« passages » : un passage par exercice ou action, dans l'ordre de la vidéo.",
    "- « debut_s » : quand le mouvement de cet exercice commence vraiment. « fin_s » : quand sa dernière répétition se termine. En secondes depuis le début de la vidéo, au dixième (ex. 12.4). Jamais au format minutes:secondes.",
    "- Laisse EN DEHORS des passages les temps morts : se placer, marcher vers le téléphone, se relever pour changer d'exercice, souffler, boire, régler le matériel.",
    "- « nom » : l'exercice ou l'action, en français, 1 à 3 mots (« Squats », « Burpees », « Rameur », « Emballage »).",
    "- Les répétitions d'un même exercice qui s'enchaînent sont UN SEUL passage. Ne coupe pas entre deux répétitions.",
    "- Le même exercice repris plus loin, après un autre, est un nouveau passage.",
    "- S'il n'y a qu'une seule action du début à la fin, ou une petite scène jouée qui se suit, rends un seul passage. N'invente jamais un changement.",
    duree ? `La vidéo dure ${duree.toFixed(1)} secondes : aucun temps ne dépasse cette valeur.` : "",
    "Réponds en JSON uniquement.",
  ].filter(Boolean).join("\n");
}

// Remet les passages au propre : dans la vidéo, dans l'ordre, sans se chevaucher, assez longs pour se voir
export function normaliserPassages(brut: unknown, duree?: number | null): Passage[] {
  const liste = Array.isArray(brut) ? brut : Array.isArray((brut as { passages?: unknown } | null)?.passages) ? (brut as { passages: unknown[] }).passages : [];
  const max = duree && duree > 0 ? duree : Infinity;
  const propres = liste.map((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const a = Number(o.debut_s), b = Number(o.fin_s);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return {
      debut_s: arrondi(Math.max(0, Math.min(a, max))), fin_s: arrondi(Math.max(0, Math.min(b, max))),
      nom: (typeof o.nom === "string" ? o.nom.trim().slice(0, 30) : "") || "Passage", garde: o.garde !== false,
    };
  }).filter((p): p is Passage => p !== null).sort((x, y) => x.debut_s - y.debut_s);
  const resultat: Passage[] = [];
  for (const p of propres) {
    const avant = resultat[resultat.length - 1];
    if (avant && p.debut_s < avant.fin_s) p.debut_s = avant.fin_s;
    if (p.fin_s - p.debut_s >= PASSAGE_MIN) resultat.push(p);
  }
  return resultat.slice(0, PASSAGES_MAX);
}

export function normaliserCoupes(brut: unknown): Coupes | undefined {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  return typeof o.clip === "string" && o.clip ? { clip: o.clip, passages: normaliserPassages(o.passages) } : undefined;
}

// « Couper ici » : coupe en deux le passage qui contient ce moment. Sans passage, on part de la vidéo entière.
export function couperIci(passages: Passage[], t: number, duree: number): Passage[] {
  const base = passages.length ? passages : [{ debut_s: 0, fin_s: arrondi(duree), nom: "Passage 1", garde: true }];
  const i = base.findIndex((p) => t - p.debut_s >= PASSAGE_MIN && p.fin_s - t >= PASSAGE_MIN);
  if (i < 0 || base.length >= PASSAGES_MAX) return passages;
  const p = base[i], u = arrondi(t);
  return [...base.slice(0, i), { ...p, fin_s: u }, { ...p, debut_s: u, nom: `Passage ${base.length + 1}` }, ...base.slice(i + 1)];
}

// Combien de secondes garder de chaque passage pour que le Reel dure à peu près la cible.
// Les passages courts restent entiers, on ne raccourcit que les longs. Ex. [12, 3, 12] pour 15 s : [6, 3, 6]
export function partagerDuree(longueurs: number[], cible: number): number[] {
  const total = longueurs.reduce((s, x) => s + x, 0);
  if (total <= cible) return longueurs;
  let reste = cible, plafond = 0;
  const tries = [...longueurs].sort((a, b) => a - b);
  for (let i = 0; i < tries.length; i++) {
    plafond = reste / (tries.length - i);
    if (tries[i] >= plafond) break;
    reste -= tries[i];
  }
  return longueurs.map((x) => Math.min(x, Math.max(plafond, 1.5)));
}

// Les passages deviennent des plans du montage. caler : pose chaque coupe sur un temps de la musique (facultatif).
export function passagesEnPlans<P extends { duree_s: number; texte_ecran: string | null; vitesse?: number; effets?: unknown }>(
  plan: P, passages: Passage[], caler: (durees: number[]) => number[] = (d) => d,
): (P & { debut_s: number; role: "accroche" | "coeur" | "chute" })[] {
  const gardes = passages.filter((p) => p.garde);
  const vitesse = plan.vitesse ?? 1;
  const longueurs = gardes.map((p) => (p.fin_s - p.debut_s) / vitesse);
  const durees = caler(partagerDuree(longueurs, plan.duree_s));
  return gardes.map((p, i) => {
    const duree = Math.min(longueurs[i], Math.max(0.5, durees[i] ?? longueurs[i]));
    return {
      ...plan, effets: undefined, duree_s: arrondi(duree),
      debut_s: arrondi(p.debut_s + ((longueurs[i] - duree) * vitesse) / 2), // le cœur de l'exercice, pas son démarrage
      texte_ecran: i === 0 ? plan.texte_ecran : null,
      role: i === 0 ? "accroche" as const : i === gardes.length - 1 ? "chute" as const : "coeur" as const,
    };
  });
}
