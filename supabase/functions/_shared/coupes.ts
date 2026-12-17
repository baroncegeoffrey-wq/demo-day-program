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
  energie?: Energie;
}

// 1 = calme (pause tenue, geste lent), 2 = normal, 3 = intense (saut, accélération)
export type Energie = 1 | 2 | 3;

// Le rythme du Reel d'inspiration : un créneau par changement de mouvement (pas par plan de caméra).
// Exemple : un Reel de 19 s filmé d'une traite = 6 créneaux (3 s calme, 2 s intense, 4 s normal...).
export interface Creneau { duree_s: number; energie: Energie }

export interface Coupes {
  clip: string;         // l'id du média découpé : si elle refilme, on recommence
  passages: Passage[];  // moins de 2 passages : rien à couper
  rythme?: Creneau[];   // le rythme de l'original (absent : pas trouvé, on répartit la durée)
  duree?: "original" | "tout"; // durée du Reel : celle de l'original (par défaut), ou tous les passages en entier
}

export const PASSAGE_MIN = 0.8;
const PASSAGES_MAX = 20;
const CRENEAU_MIN = 0.6; // la règle du montage : jamais moins de 0,6 s par plan
const arrondi = (x: number) => Math.round(x * 100) / 100;

export const SCHEMA_COUPES = {
  type: "object",
  properties: {
    passages: {
      type: "array",
      items: {
        type: "object",
        properties: { debut_s: { type: "number" }, fin_s: { type: "number" }, nom: { type: "string" }, energie: { type: "integer", enum: [1, 2, 3] } },
        required: ["debut_s", "fin_s", "nom", "energie"],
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
    "- « energie » : 1 = calme (position tenue, geste lent), 2 = normal, 3 = intense (saut, vitesse, effort explosif).",
    duree ? `La vidéo dure exactement ${duree.toFixed(1)} secondes. Regarde-la JUSQU'À LA FIN, sans t'arrêter en route : aucun temps ne dépasse cette valeur.` : "Regarde la vidéo jusqu'à la fin.",
    "Réponds en JSON uniquement.",
  ].filter(Boolean).join("\n");
}

export function construirePromptRythme(): string {
  return [
    "Tu es monteur vidéo. Voici un Reel qui a bien marché. Décris son RYTHME, pour qu'on puisse monter une autre vidéo sur le même tempo.",
    "« passages » : la vidéo ENTIÈRE, de 0 à la dernière seconde, découpée à chaque changement visible : nouveau plan, zoom, changement de mouvement ou d'exercice. Même si tout est filmé en un seul plan, un nouveau mouvement est un nouveau passage.",
    "- Les passages se suivent sans trou : « debut_s » d'un passage = « fin_s » du précédent. En secondes depuis le début, au dixième. Jamais au format minutes:secondes.",
    "- « nom » : le mouvement ou l'action, 1 à 3 mots.",
    "- « energie » : 1 = calme (position tenue, geste lent), 2 = normal, 3 = intense (saut, vitesse, effort explosif).",
    "- Ne coupe pas entre deux répétitions identiques.",
    "Réponds en JSON uniquement.",
  ].join("\n");
}

const lireEnergie = (x: unknown): Energie => (x === 1 || x === 3 ? x : 2);

// Le rythme de l'original. Moins de 2 créneaux : rien à suivre. Les trop courts sont fondus dans le précédent.
export function normaliserRythme(brut: unknown): Creneau[] {
  const liste = Array.isArray(brut) ? brut : Array.isArray((brut as { passages?: unknown } | null)?.passages) ? (brut as { passages: unknown[] }).passages : [];
  const r: Creneau[] = [];
  for (const x of liste) {
    const o = (x ?? {}) as Record<string, unknown>;
    const d = o.duree_s !== undefined ? Number(o.duree_s) : Number(o.fin_s) - Number(o.debut_s);
    if (!Number.isFinite(d) || d <= 0) continue;
    const avant = r[r.length - 1];
    if (avant && (d < CRENEAU_MIN || r.length >= PASSAGES_MAX)) avant.duree_s = arrondi(avant.duree_s + d);
    else r.push({ duree_s: arrondi(Math.min(d, 40)), energie: lireEnergie(o.energie) });
  }
  return r.length > 1 ? r : [];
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
      ...(o.energie !== undefined ? { energie: lireEnergie(o.energie) } : {}),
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
  if (typeof o.clip !== "string" || !o.clip) return undefined;
  const rythme = normaliserRythme(o.rythme);
  return { clip: o.clip, passages: normaliserPassages(o.passages), ...(rythme.length ? { rythme } : {}), ...(o.duree === "tout" ? { duree: "tout" as const } : {}) };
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

// Associe chaque créneau de l'original à un passage de la vidéo. C'est du calcul, pas de l'IA : même entrée, même résultat.
// Les règles : on garde l'ordre de la vidéo, on n'oublie aucun exercice, et l'énergie doit se ressembler.
// Exemple : 6 créneaux et 4 exercices : deux exercices longs prennent 2 créneaux chacun (deux moments différents).
// Rend, pour chaque créneau, le numéro du passage.
export function associer(longueurs: number[], energies: Energie[], creneaux: Creneau[]): { passage: number; duree_s: number }[] {
  const m = longueurs.length;
  // Moins de créneaux que d'exercices : on coupe le plus long en deux, jusqu'à ce que chaque exercice ait sa place
  const c = creneaux.map((x) => ({ ...x }));
  while (c.length < m) {
    const i = c.reduce((b, x, k) => (x.duree_s > c[b].duree_s ? k : b), 0);
    const moitie = c[i].duree_s / 2;
    c.splice(i, 1, { ...c[i], duree_s: moitie }, { ...c[i], duree_s: moitie });
  }
  const n = c.length;
  // cout(j, a, b) : le passage j prend les créneaux a à b-1. On paie l'écart d'énergie, et très cher ce qui ne rentre pas.
  const cout = (j: number, a: number, b: number) => {
    let total = 0, ecart = 0;
    for (let i = a; i < b; i++) { total += c[i].duree_s; ecart += Math.abs(c[i].energie - energies[j]) * c[i].duree_s; }
    return ecart + Math.max(0, total - longueurs[j]) * 10 + (b - a - 1) * 0.1;
  };
  const prix = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const depuis = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  prix[0][0] = 0;
  for (let j = 1; j <= m; j++) for (let b = j; b <= n - (m - j); b++) for (let a = j - 1; a < b; a++) {
    const p = prix[j - 1][a] + cout(j - 1, a, b);
    if (p < prix[j][b]) { prix[j][b] = p; depuis[j][b] = a; }
  }
  const r = c.map((x) => ({ passage: 0, duree_s: x.duree_s }));
  for (let j = m, b = n; j > 0; j--) { const a = depuis[j][b]; for (let i = a; i < b; i++) r[i].passage = j - 1; b = a; }
  return r;
}

// Les passages deviennent des plans du montage. caler : pose chaque coupe sur un temps de la musique (facultatif).
// Avec le rythme de l'original, chaque plan prend la durée d'un créneau. Sans lui, on partage la durée entre les passages.
export function passagesEnPlans<P extends { duree_s: number; texte_ecran: string | null; vitesse?: number; effets?: unknown }>(
  plan: P, passages: Passage[], caler: (durees: number[]) => number[] = (d) => d, { rythme, duree }: Pick<Coupes, "rythme" | "duree"> = {},
): (P & { debut_s: number; role: "accroche" | "coeur" | "chute" })[] {
  const gardes = passages.filter((p) => p.garde);
  if (!gardes.length) return [];
  const vitesse = plan.vitesse ?? 1;
  const longueurs = gardes.map((p) => (p.fin_s - p.debut_s) / vitesse);
  const choix = duree === "tout" ? longueurs.map((d, i) => ({ passage: i, duree_s: d }))
    : rythme && rythme.length > 1 ? associer(longueurs, gardes.map((p) => p.energie ?? 2), rythme)
    : partagerDuree(longueurs, plan.duree_s).map((d, i) => ({ passage: i, duree_s: d }));
  const calees = caler(choix.map((x) => x.duree_s));
  const plans: (P & { debut_s: number; role: "accroche" | "coeur" | "chute" })[] = [];
  gardes.forEach((p, j) => {
    let durees = choix.flatMap((x, i) => (x.passage === j ? [Math.max(0.5, calees[i] ?? x.duree_s)] : []));
    // Trop long pour ce passage : on resserre. Un moment deviendrait trop court pour se voir : on l'enlève.
    const serrer = (l: number[]) => { const somme = l.reduce((t, x) => t + x, 0); return somme > longueurs[j] ? l.map((x) => (x * longueurs[j]) / somme) : l; };
    while (durees.length > 1 && Math.min(...serrer(durees)) < 0.5) durees.splice(durees.indexOf(Math.min(...durees)), 1);
    durees = serrer(durees);
    // Plusieurs moments du même exercice : répartis du début à la fin. Un seul : le cœur de l'exercice, pas son démarrage.
    const vide = Math.max(0, longueurs[j] - durees.reduce((s, x) => s + x, 0)) / (durees.length + 1);
    let t = vide;
    for (const d of durees) {
      plans.push({ ...plan, effets: undefined, duree_s: arrondi(d), debut_s: arrondi(p.debut_s + t * vitesse), texte_ecran: null, role: "coeur" });
      t += d + vide;
    }
  });
  return plans.map((x, i) => ({
    ...x, texte_ecran: i === 0 ? plan.texte_ecran : null,
    role: i === 0 ? "accroche" as const : i === plans.length - 1 ? "chute" as const : "coeur" as const,
  }));
}
