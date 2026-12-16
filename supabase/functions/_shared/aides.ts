// Program : logique des aides de création (storyboard vidéo, composition photo).
// Code pur (pas d'appel réseau) : testable seul, utilisé par la fonction generer-aides.

// ---------- Les formats ----------

export type Position = "gauche" | "centre" | "droite";

export const CADRAGES = ["tres_large", "large", "moyen", "serre", "gros_plan", "detail"] as const;
export const ANGLES = ["face", "cote_gauche", "cote_droit", "dessus", "contre_plongee", "plongee", "dos"] as const;
export const MOUVEMENTS = ["fixe", "main", "travelling", "panoramique", "zoom"] as const;
export const POSITIONS = ["gauche", "centre", "droite"] as const;
// Le rôle d'un plan dans le Reel : l'accroche (les 3 premières secondes), le cœur, la chute (la fin qui fait réagir)
export const ROLES = ["accroche", "coeur", "chute"] as const;

export interface Figure {
  label: string;        // qui est dans le cadre : « Lui », « Elle », « Le produit »
  position: Position;   // où dans le cadre (sert au schéma dessiné par l'app)
}

// Ce qui est ajouté AU MONTAGE sur une prise (rien à filmer en plus).
// Exemple : une seule prise fixe de Léa et Tom, puis zoom sur Léa à 9 s, zoom sur Tom à 17 s, image figée en noir et blanc à 22 s.
export const EFFETS = ["zoom", "arret", "texte"] as const;
export interface Effet {
  type: typeof EFFETS[number];
  debut_s: number;         // en secondes depuis le début du plan, dans le Reel fini
  fin_s: number;
  sur: string | null;      // zoom : sur qui ou quoi (« Elle », « la bouteille »)
  x: number;               // zoom : centre visé, de 0 (gauche) à 1 (droite)
  y: number;               // zoom : de 0 (haut) à 1 (bas)
  force: number;           // zoom : 1,2 à 2,2
  noir_et_blanc: boolean;  // arret : l'image figée passe en noir et blanc
  texte: string | null;    // texte : ce qui s'affiche
}

export interface Plan {
  numero: number;
  debut_source: string | null;  // moment du plan dans le Reel source, « m:ss » (null si vidéo non analysée)
  duree_s: number;              // durée conseillée dans le Reel de la créatrice
  cadrage: typeof CADRAGES[number];
  angle: typeof ANGLES[number];
  mouvement: typeof MOUVEMENTS[number];
  figures: Figure[];            // 0 à 3 éléments dans le cadre, une figure par personne
  role?: typeof ROLES[number];  // accroche, coeur ou chute (facultatif : absent des anciens storyboards)
  titre_court?: string;         // 3 à 5 mots pour la carte du plan : « Vous deux face caméra »
  action: string;               // quoi filmer, en une phrase
  texte_ecran: string | null;   // texte incrusté, ou null
  astuce: string | null;        // conseil pratique, ou null
  effets?: Effet[];             // ajoutés au montage (facultatif : absent des anciens storyboards)
}

export interface Storyboard {
  version: 1;
  type: "video";
  video_source_analysee: boolean;
  titre: string;
  pourquoi_ca_marche: string;
  concept?: string;             // le format en une phrase : « Deux tenues, le public vote »
  adaptation?: string;          // ce qu'on change pour la marque
  duree_totale_s: number;
  plans: Plan[];
  montage: { rythme: string; transitions: string; musique: string; sous_titres: boolean; outil: string };
  materiel: string[];
  legende_suggeree: string;
  hashtags: string[];
}

export interface ImageConseil {
  numero: number;
  cadrage: typeof CADRAGES[number];
  angle: typeof ANGLES[number];
  sujet: string;
  position_sujet: Position;
  lumiere: string;
  decor: string;
  pose: string;
  accessoires: string[];
  a_eviter: string;
}

export interface Composition {
  version: 1;
  type: "photo";
  titre: string;
  pourquoi_ca_marche: string;
  images: ImageConseil[];       // 1 pour une photo, 2 à 10 pour un carrousel
  retouche: string;
  legende_suggeree: string;
  hashtags: string[];
}

// ---------- Les données d'entrée ----------

export interface Contexte {
  idee: {
    titre: string;
    format: string;              // reel, carrousel, photo
    ambiance: string | null;
    pourquoi_proposee: string;
    compte_source: string;
    nb_vues: number | null;
    nb_jaime: number | null;
  };
  marque: {
    nom_marque: string | null;
    activite: string | null;
    cible: string | null;
    ton: string | null;
    niche: string | null;
    territoire_marque: string | null;
  };
  source: {
    legende: string | null;      // légende du post source (Business Discovery)
    a_la_video: boolean;         // la vidéo est jointe à la requête
    a_l_image: boolean;          // la miniature ou l'image est jointe
  };
}

export function estVideo(format: string): boolean {
  return /reel|video|vid[ée]o/i.test(format);
}

// ---------- Les schémas JSON envoyés à Gemini ----------

const str = { type: "string" };
const strOuNull = { type: ["string", "null"] };
const enumDe = (vals: readonly string[]) => ({ type: "string", enum: [...vals] });

export const SCHEMA_STORYBOARD = {
  type: "object",
  properties: {
    titre: str,
    concept: str,
    adaptation: str,
    pourquoi_ca_marche: str,
    duree_totale_s: { type: "integer" },
    plans: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          numero: { type: "integer" },
          debut_source: strOuNull,
          duree_s: { type: "integer" },
          cadrage: enumDe(CADRAGES),
          angle: enumDe(ANGLES),
          mouvement: enumDe(MOUVEMENTS),
          role: enumDe(ROLES),
          titre_court: str,
          figures: {
            type: "array",
            maxItems: 3,
            items: {
              type: "object",
              properties: { label: str, position: enumDe(POSITIONS) },
              required: ["label", "position"],
            },
          },
          action: str,
          texte_ecran: strOuNull,
          astuce: strOuNull,
          effets: {
            type: "array",
            maxItems: 8,
            items: {
              type: "object",
              properties: {
                type: enumDe(EFFETS), debut_s: { type: "number" }, fin_s: { type: "number" }, sur: strOuNull,
                x: { type: "number" }, y: { type: "number" }, force: { type: "number" }, noir_et_blanc: { type: "boolean" }, texte: strOuNull,
              },
              required: ["type", "debut_s", "fin_s", "sur", "x", "y", "force", "noir_et_blanc", "texte"],
            },
          },
        },
        required: ["numero", "debut_source", "duree_s", "cadrage", "angle", "mouvement", "role", "titre_court", "figures", "action", "texte_ecran", "astuce", "effets"],
      },
    },
    montage: {
      type: "object",
      properties: { rythme: str, transitions: str, musique: str, sous_titres: { type: "boolean" }, outil: str },
      required: ["rythme", "transitions", "musique", "sous_titres", "outil"],
    },
    materiel: { type: "array", items: str },
    legende_suggeree: str,
    hashtags: { type: "array", items: str },
  },
  required: ["titre", "concept", "adaptation", "pourquoi_ca_marche", "duree_totale_s", "plans", "montage", "materiel", "legende_suggeree", "hashtags"],
};

export const SCHEMA_COMPOSITION = {
  type: "object",
  properties: {
    titre: str,
    pourquoi_ca_marche: str,
    images: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      items: {
        type: "object",
        properties: {
          numero: { type: "integer" },
          cadrage: enumDe(CADRAGES),
          angle: enumDe(ANGLES),
          sujet: str,
          position_sujet: enumDe(POSITIONS),
          lumiere: str,
          decor: str,
          pose: str,
          accessoires: { type: "array", items: str },
          a_eviter: str,
        },
        required: ["numero", "cadrage", "angle", "sujet", "position_sujet", "lumiere", "decor", "pose", "accessoires", "a_eviter"],
      },
    },
    retouche: str,
    legende_suggeree: str,
    hashtags: { type: "array", items: str },
  },
  required: ["titre", "pourquoi_ca_marche", "images", "retouche", "legende_suggeree", "hashtags"],
};

// ---------- Le prompt ----------

const v = (x: unknown) => (x === null || x === undefined || x === "" ? "non renseigné" : String(x));

// ---------- Premier temps : observer le montage de l'original ----------
// Gemini décrit ce qu'il voit, morceau par morceau, sans rien inventer. C'est le code qui en déduit les prises.
// Exemple : 8 morceaux filmés par la caméra nº 1 (normal, zoom sur elle, normal, zoom sur lui...) = 1 prise et ses effets.

export const SCHEMA_DECOUPAGE = {
  type: "object",
  properties: {
    cameras: { type: "array", items: { type: "object", properties: { numero: { type: "integer" }, decor: str, angle: str }, required: ["numero", "decor", "angle"] } },
    duree_s: { type: "number" },
    morceaux: {
      type: "array",
      items: {
        type: "object",
        properties: {
          debut_s: { type: "number" }, fin_s: { type: "number" }, camera: { type: "integer" }, agrandi: { type: "boolean" }, sur: strOuNull,
          x: { type: "number" }, y: { type: "number" }, force: { type: "number" }, fige: { type: "boolean" }, noir_et_blanc: { type: "boolean" }, texte: strOuNull,
        },
        required: ["debut_s", "fin_s", "camera", "agrandi", "sur", "x", "y", "force", "fige", "noir_et_blanc", "texte"],
      },
    },
  },
  required: ["cameras", "duree_s", "morceaux"],
};

export const PROMPT_DECOUPAGE = [
  "Tu es monteur vidéo. Observe cette vidéo et décris son montage. N'interprète pas l'histoire, décris seulement l'image.",
  "1. « cameras » : la liste des endroits où la caméra a été posée. Une caméra = un décor et un angle. Si le décor derrière les gens est le même, vu du même côté, c'est la MÊME caméra, même si l'image est soudain agrandie sur une personne, figée, ou en noir et blanc.",
  "2. « morceaux » : toute la vidéo, du début à la fin, sans trou. Un nouveau morceau à CHAQUE changement brusque de l'image, même s'il dure moins d'une seconde : l'image s'agrandit d'un coup sur quelqu'un, revient, se fige, passe en noir et blanc, reprend, un texte apparaît ou disparaît, la scène change.",
  "Pour chaque morceau :",
  "- « debut_s » et « fin_s » : en secondes, au dixième (ex. 9.3 et 10.0).",
  "- « camera » : son numéro dans la liste.",
  "- « agrandi » : true si on voit le même décor que d'habitude avec cette caméra, mais de plus près (recadrage ajouté au montage). « sur » : qui ou quoi est agrandi (« Elle », « Lui », « la bouteille »). « x » et « y » : où cette personne se trouve dans l'image NORMALE, pas agrandie (0 = gauche ou haut, 1 = droite ou bas). « force » : combien de fois plus grand (1.2 à 2.2). Sinon : false, null, 0.5, 0.5, 1.",
  "- « fige » : true si plus rien ne bouge (arrêt sur image). « noir_et_blanc » : true si l'image est en noir et blanc alors que le reste est en couleur.",
  "- « texte » : le titre ajouté à l'écran pendant ce morceau, mot pour mot, ou null.",
  "3. « duree_s » : la durée totale de la vidéo.",
].join("\n");

export interface Prise { debut_s: number; duree_s: number; effets: Effet[]; texte: { contenu: string; debut_s: number; fin_s: number } | null }

// Les morceaux qui se suivent avec la même caméra forment une seule prise. Le reste devient des effets.
export function normaliserDecoupage(brut: unknown): Prise[] | null {
  const o = (brut ?? {}) as Record<string, unknown>;
  const n = (x: unknown, d: number) => (Number.isFinite(Number(x)) && x !== null ? Number(x) : d);
  const morceaux = (Array.isArray(o.morceaux) ? o.morceaux : []).map((m) => {
    const q = (m ?? {}) as Record<string, unknown>;
    return {
      debut: n(q.debut_s, -1), fin: n(q.fin_s, -1), camera: n(q.camera, 1), agrandi: q.agrandi === true, sur: texteOuNull(q.sur), x: n(q.x, 0.5), y: n(q.y, 0.5),
      force: n(q.force, 1.6), fige: q.fige === true, gris: q.noir_et_blanc === true, texte: texteOuNull(q.texte),
    };
  }).filter((m) => m.debut >= 0 && m.fin > m.debut).sort((a, b) => a.debut - b.debut);
  if (!morceaux.length) return null;

  const groupes: (typeof morceaux)[] = [];
  for (const m of morceaux) {
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier[0].camera === m.camera) dernier.push(m); else groupes.push([m]);
  }
  return groupes.map((g, i) => {
    const debut = i === 0 ? 0 : g[0].debut;
    const fin = i < groupes.length - 1 ? groupes[i + 1][0].debut : g[g.length - 1].fin;
    const duree = Math.max(1, fin - debut);
    const effets: unknown[] = [];
    // Deux morceaux voisins avec le même effet (un texte arrive pendant l'arrêt sur image) : un seul effet
    const suite = (garde: (m: (typeof g)[number]) => string | null) => {
      const liste: { cle: string; debut: number; fin: number; m: (typeof g)[number] }[] = [];
      for (const m of g) {
        const cle = garde(m), avant = liste[liste.length - 1];
        if (!cle) continue;
        if (avant && avant.cle === cle && m.debut - avant.fin < 0.15) avant.fin = m.fin;
        else liste.push({ cle, debut: m.debut, fin: m.fin, m });
      }
      return liste.map((x) => ({ ...x, debut_s: x.debut - debut, fin_s: x.fin - debut }));
    };
    // Toute la prise est agrandie, ou toute en noir et blanc : c'est son cadrage ou son style, pas un effet
    if (!g.every((m) => m.agrandi)) {
      for (const z of suite((m) => (m.agrandi && !m.fige ? (m.sur ?? "zoom").toLowerCase() : null))) effets.push({ type: "zoom", ...z, sur: z.m.sur, x: z.m.x, y: z.m.y, force: z.m.force });
    }
    if (!g.every((m) => m.fige || m.gris)) {
      for (const a of suite((m) => (m.fige || m.gris ? "arret" : null))) effets.push({ type: "arret", ...a, noir_et_blanc: a.m.gris });
    }
    const textes = suite((m) => (m.texte ? "texte" : null));
    const t = textes.sort((a, b) => (b.fin - b.debut) - (a.fin - a.debut))[0];
    return {
      debut_s: Math.round(debut * 10) / 10, duree_s: Math.round(duree * 10) / 10, effets: normaliserEffets(effets, duree),
      texte: t ? { contenu: t.m.texte!, debut_s: Math.round(t.debut_s * 10) / 10, fin_s: Math.round(t.fin_s * 10) / 10 } : null,
    };
  });
}

const PRISES_MAX = 6; // au-delà, la vidéo est trop coupée pour être refaite à l'identique : Gemini simplifie
export const decoupageImposable = (p: Prise[] | null): p is Prise[] => !!p && p.length <= PRISES_MAX;

function consigneDecoupage(prises: Prise[]): string {
  return [
    "La vidéo du post source est jointe. Son découpage a déjà été mesuré, il est JUSTE, respecte-le :",
    `la créatrice devra filmer exactement ${prises.length === 1 ? "UNE SEULE PRISE, d'une traite" : prises.length + " plans"}. Rends exactement ${prises.length} plan${prises.length > 1 ? "s" : ""}, dans cet ordre :`,
    ...prises.map((p, i) => `- Plan ${i + 1} : de ${p.debut_s} s à ${Math.round((p.debut_s + p.duree_s) * 10) / 10} s${p.texte ? `, texte affiché : « ${p.texte.contenu} »` : ", sans texte"}`),
    prises.length === 1 ? "« action » raconte toute la scène, du début à la fin, en 2 phrases courtes maximum." : "",
    "Les zooms, arrêts sur image et passages en noir et blanc sont ajoutés par l'app au montage : n'en parle nulle part, et mets « effets » à [].",
    "« texte_ecran » : le texte affiché dans ce plan, réécrit pour la marque, ou null s'il n'y en a pas.",
  ].filter(Boolean).join("\n");
}

// Le découpage mesuré passe devant ce que Gemini a écrit
export function appliquerDecoupage(s: Storyboard, prises: Prise[]): Storyboard {
  let plans = s.plans;
  if (prises.length === 1 && plans.length > 1) plans = [{ ...plans[0], action: plans.map((p) => p.action).join(" "), texte_ecran: plans.map((p) => p.texte_ecran).filter(Boolean).pop() ?? null }];
  if (plans.length !== prises.length) return s;
  const finis = plans.map((p, i) => {
    const m = prises[i];
    const duree_s = Math.round(Math.min(prises.length === 1 ? 40 : 15, Math.max(1, m.duree_s)));
    // Le texte arrive en cours de route : l'app l'affiche au bon moment
    const enCours = !!p.texte_ecran && !!m.texte && m.texte.debut_s > 1;
    const bruts: unknown[] = [...m.effets, ...(enCours ? [{ type: "texte", debut_s: m.texte!.debut_s, fin_s: Math.max(m.texte!.fin_s, m.texte!.debut_s + 2), texte: p.texte_ecran }] : [])];
    return {
      ...p, duree_s, debut_source: `${Math.floor(m.debut_s / 60)}:${String(Math.floor(m.debut_s % 60)).padStart(2, "0")}`,
      texte_ecran: enCours ? null : p.texte_ecran, effets: normaliserEffets(bruts, duree_s),
    };
  });
  return { ...s, plans: finis, duree_totale_s: finis.reduce((t, p) => t + p.duree_s, 0) };
}

export function construirePrompt(c: Contexte, prises: Prise[] | null = null): string {
  const video = estVideo(c.idee.format);
  const lignes = [
    "Tu es directeur·rice de création pour des petites marques sur Instagram.",
    "Une créatrice a gardé l'idée ci-dessous. Ton travail : lui expliquer, plan par plan, comment la refaire AVEC SES PROPRES PRODUITS ET SES PROPRES PHOTOS OU VIDÉOS.",
    "On ne copie pas le post source : on reprend ce qui l'a fait marcher (structure, rythme, accroche) et on l'adapte à sa marque.",
    "",
    "## L'idée",
    `- Titre : ${v(c.idee.titre)}`,
    `- Format : ${v(c.idee.format)}`,
    `- Ambiance : ${v(c.idee.ambiance)}`,
    `- Pourquoi on lui propose : ${v(c.idee.pourquoi_proposee)}`,
    `- Post source : ${v(c.idee.compte_source)}, ${v(c.idee.nb_vues)} vues, ${v(c.idee.nb_jaime)} j'aime`,
    `- Légende du post source : ${v(c.source.legende)}`,
    "",
    "## Sa marque",
    `- Nom : ${v(c.marque.nom_marque)}`,
    `- Activité : ${v(c.marque.activite)}`,
    `- Cible : ${v(c.marque.cible)}`,
    `- Ton : ${v(c.marque.ton)}`,
    `- Niche : ${v(c.marque.niche)}`,
    `- Univers : ${v(c.marque.territoire_marque)}`,
    "",
    "## Ce que tu as sous les yeux",
  ];
  if (c.source.a_la_video && prises) {
    lignes.push(consigneDecoupage(prises));
  } else if (c.source.a_la_video) {
    lignes.push("La vidéo du post source est jointe. Regarde-la en entier, repère chaque changement de plan et note son moment de début au format m:ss dans « debut_source ». Reprends le MÊME découpage : un plan du storyboard = un plan de la vidéo, et « duree_s » = sa durée réelle dans la vidéo (même rythme de coupes). « texte_ecran » reprend l'idée du texte affiché à ce moment-là dans la vidéo, réécrit pour la marque. Si la vidéo n'a AUCUNE coupe (un seul plan fixe ou un plan-séquence du début à la fin), rends UN SEUL plan, de la durée totale de la vidéo : la créatrice filmera une seule prise d'une traite. Ne découpe jamais une prise continue en plusieurs plans.");
    lignes.push(
      "",
      "## Très important : ce qu'on FILME n'est pas ce qu'on ajoute AU MONTAGE",
      "Un nouveau plan, c'est quand il a fallu déplacer la caméra ou refilmer : autre décor, autre angle, autre moment. Pose-toi la question à chaque changement : « la caméra a-t-elle bougé, ou a-t-on seulement agrandi la même image ? »",
      "- Même décor, même angle, l'action continue, mais l'image est soudain plus serrée sur une personne puis revient : c'est un ZOOM AU MONTAGE, pas un nouveau plan.",
      "- L'image se fige, passe en noir et blanc, ou un texte apparaît : c'est un EFFET, pas un nouveau plan.",
      "- Un petit saut dans le temps avec exactement le même cadre : c'est la même prise.",
      "Méthode : parcours la vidéo du début à la fin, sans sauter de passage, et relève CHAQUE changement brusque de l'image, même s'il dure moins d'une seconde. Il y en a souvent plusieurs, sur des personnes différentes. Note le début et la fin au dixième de seconde (ex. 9.3 et 10.0). Vérifie ensuite que la fin du dernier effet et « duree_s » collent à la vraie durée de la vidéo.",
      "Dans ces cas, garde UN SEUL plan et décris chaque ajout dans « effets », dans l'ordre. Exemple : un couple filmé téléphone posé pendant 30 s, avec un bref gros plan sur l'un, plus tard un autre sur l'autre, puis une image figée en noir et blanc pendant que le titre apparaît = 1 plan de 30 s et 4 effets (2 « zoom », 1 « arret », 1 « texte »). Surtout pas 3 plans.",
    );
  } else if (c.source.a_l_image) {
    lignes.push("Seule la miniature du post source est jointe (pas la vidéo). Mets « debut_source » à null. Appuie-toi sur la miniature, la légende et les infos ci-dessus.");
  } else {
    lignes.push("Aucun média du post source n'est joint. Mets « debut_source » à null. Appuie-toi sur les infos ci-dessus.");
  }
  lignes.push("", "## Règles");
  if (video) {
    lignes.push(
      "- « titre » : le nom de TON idée pour la marque, en français, 3 à 7 mots, sans emoji (ex. « Notre duo à l'Hyrox »). Ne recopie jamais le titre anglais du post source.",
      "- « texte_ecran » et tous les textes : en français correct, AVEC tous les accents (é, è, à, ç...), pour la marque.",
      "- « concept » : le format du post source en UNE phrase simple, comme si tu l'expliquais à une amie (ex. « Deux tenues côte à côte, le public vote en commentaire »).",
      "- « adaptation » : en une phrase, ce que la créatrice garde de l'original et ce qu'elle change pour SA marque.",
      "- « pourquoi_ca_marche » : une phrase sur le ressort psychologique (curiosité, humour, avant/après, identification...).",
      prises ? "- Le nombre de plans et leur durée sont imposés plus haut." : "- Rends autant de plans que l'original en a vraiment : 1 seul si c'est une prise continue, sinon 2 à 5, pour un Reel de 7 à 20 secondes au total (jusqu'à 30 s pour une prise unique). Moins de plans, c'est plus facile à filmer.",
      "- « duree_totale_s » = la somme des « duree_s ».",
      "- « role » : le 1er plan est « accroche » (il doit arrêter le pouce en moins de 3 secondes), le dernier est « chute » (la fin qui fait réagir, commenter ou partager), les autres « coeur ».",
      "- « titre_court » : 3 à 5 mots qui résument le plan pour sa vignette (ex. « Vous deux face caméra », « Gros plan sur la matière »).",
      "- Chaque plan doit être filmable par une personne seule avec un téléphone (et un trépied si besoin).",
      "- « figures » : ce qui est dans le cadre, 3 maximum, avec leur place (gauche, centre, droite). UNE figure PAR PERSONNE : pour un couple, deux figures « Lui » et « Elle », jamais une seule figure « Couple ». Un produit seul : une figure « Le produit » au centre.",
      "- « action » : une phrase courte qui commence par un verbe, au tutoiement, qui dit exactement quoi faire devant l'objectif. Pas de jargon de tournage.",
      "- « texte_ecran » : le texte incrusté (6 mots max) ou null. S'il n'apparaît qu'en cours de plan, mets null ici et un effet « texte ».",
      "- « effets » : liste vide si rien n'est ajouté au montage. « debut_s » et « fin_s » : en secondes depuis le début du plan. Pour « zoom » : « sur » dit qui ou quoi, « x » et « y » sont le centre visé dans l'image NON zoomée (0 = gauche ou haut, 1 = droite ou bas), « force » entre 1.2 et 2.2. Pour « arret » (image figée) : « noir_et_blanc ». Pour « texte » : « texte », 6 mots max, réécrit pour la marque. Les champs inutiles : null, 0.5, 1.5 ou false.",
      "- « action » ne parle jamais des zooms ni des effets : la créatrice n'a pas à les faire, l'app s'en charge.",
      "- « montage » : comment assembler les plans (rythme, transitions, type de musique sans citer de titre protégé, sous-titres, outil gratuit comme CapCut ou l'éditeur Instagram).",
    );
  } else {
    lignes.push(
      "- Rends des conseils de composition : 1 image pour une photo, 3 à 6 pour un carrousel.",
      "- Chaque image doit être réalisable avec un téléphone, à la maison ou en extérieur.",
      "- « position_sujet » : où placer le sujet (gauche, centre ou droite, en pensant à la règle des tiers).",
    );
  }
  lignes.push(
    "- « legende_suggeree » : une légende prête à publier, dans le ton de la marque, 2 phrases max.",
    "- « hashtags » : 5 hashtags pertinents, en minuscules, avec le #.",
    "- Écris tout en français simple. N'invente pas de chiffres.",
  );
  return lignes.join("\n");
}

// ---------- Validation et nettoyage de la réponse ----------

// Gemini oublie parfois les apostrophes : « l humour » devient « l'humour » (mais « 30 s et » ne change pas)
export const apostrophes = (t: string) => t.replace(/(^|[\s«(])(?<!\d\s)([ldjmtsnc]|qu) (?=[aeiouyhàâéèêëîïôùûœ])/giu, "$1$2'");
function texte(x: unknown, defaut = ""): string {
  return typeof x === "string" ? apostrophes(x.trim()) : defaut;
}
function texteOuNull(x: unknown): string | null {
  const t = texte(x);
  return t ? t : null;
}
function entier(x: unknown, min: number, max: number, defaut: number): number {
  const n = typeof x === "number" ? Math.round(x) : parseInt(String(x), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut;
}
function dans<T extends string>(x: unknown, vals: readonly T[], defaut: T): T {
  return (vals as readonly string[]).includes(x as string) ? (x as T) : defaut;
}
function liste(x: unknown, max = 20): string[] {
  return Array.isArray(x) ? x.map((e) => texte(e)).filter(Boolean).slice(0, max) : [];
}
function hashtags(x: unknown): string[] {
  return liste(x, 10).map((h) => (h.startsWith("#") ? h : "#" + h).toLowerCase().replace(/\s+/g, ""));
}
function timecode(x: unknown): string | null {
  const t = texte(x);
  const m = t.match(/^(\d{1,2}):(\d{2})/);
  return m ? `${parseInt(m[1], 10)}:${m[2]}` : null;
}

export class ReponseInvalide extends Error {}

export function lireJson(brut: string): unknown {
  const t = brut.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const debut = t.indexOf("{"), fin = t.lastIndexOf("}");
    if (debut >= 0 && fin > debut) {
      try { return JSON.parse(t.slice(debut, fin + 1)); } catch { /* on tombe sur l'erreur */ }
    }
    throw new ReponseInvalide("La réponse de Gemini n'est pas du JSON lisible.");
  }
}

// Garde les effets utilisables : dans le plan, assez longs pour se voir, dans l'ordre
export function normaliserEffets(brut: unknown, duree: number): Effet[] {
  const nombre = (x: unknown, min: number, max: number, defaut: number) => {
    const n = typeof x === "number" ? x : parseFloat(String(x));
    return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n)) * 100) / 100 : defaut;
  };
  return (Array.isArray(brut) ? brut : []).slice(0, 8).flatMap((e): Effet[] => {
    const q = (e ?? {}) as Record<string, unknown>;
    if (!(EFFETS as readonly string[]).includes(q.type as string)) return [];
    const type = q.type as Effet["type"];
    const debut_s = nombre(q.debut_s, 0, duree, -1), fin_s = nombre(q.fin_s, 0, duree, -1);
    const texteEffet = type === "texte" ? texteOuNull(q.texte)?.slice(0, 60) ?? null : null;
    if (debut_s < 0 || fin_s - debut_s < 0.4 || (type === "texte" && !texteEffet)) return [];
    return [{
      type, debut_s, fin_s, sur: type === "zoom" ? texteOuNull(q.sur) : null,
      x: nombre(q.x, 0, 1, 0.5), y: nombre(q.y, 0, 1, 0.5), force: nombre(q.force, 1.2, 2.2, 1.6),
      noir_et_blanc: type === "arret" && q.noir_et_blanc === true, texte: texteEffet,
    }];
  }).sort((x, y) => x.debut_s - y.debut_s);
}

export function normaliserStoryboard(brut: unknown, videoAnalysee: boolean): Storyboard {
  const o = (brut ?? {}) as Record<string, unknown>;
  const plansBruts = Array.isArray(o.plans) ? o.plans : [];
  const plans: Plan[] = plansBruts.slice(0, 6).map((p, i) => {
    const q = (p ?? {}) as Record<string, unknown>;
    const figures = Array.isArray(q.figures)
      ? q.figures.slice(0, 3).map((f) => {
          const g = (f ?? {}) as Record<string, unknown>;
          return { label: texte(g.label, "?"), position: dans(g.position, POSITIONS, "centre") };
        })
      : [];
    return {
      numero: i + 1,
      debut_source: videoAnalysee ? timecode(q.debut_source) : null,
      // Une prise unique peut durer tout le Reel
      duree_s: entier(q.duree_s, 1, plansBruts.length === 1 ? 40 : 15, 3),
      cadrage: dans(q.cadrage, CADRAGES, "moyen"),
      angle: dans(q.angle, ANGLES, "face"),
      mouvement: dans(q.mouvement, MOUVEMENTS, "fixe"),
      figures,
      role: dans(q.role, ROLES, i === 0 ? "accroche" : i === plansBruts.length - 1 ? "chute" : "coeur"),
      titre_court: texte(q.titre_court) || texte(q.action).split(/\s+/).slice(0, 4).join(" "),
      action: texte(q.action),
      texte_ecran: texteOuNull(q.texte_ecran),
      astuce: texteOuNull(q.astuce),
      effets: normaliserEffets(q.effets, entier(q.duree_s, 1, plansBruts.length === 1 ? 40 : 15, 3)),
    };
  }).filter((p) => p.action).map((p, i, tous) => ({
    ...p,
    numero: i + 1,
    // Le 1er plan est toujours l'accroche, le dernier la chute
    role: i === 0 ? "accroche" as const : i === tous.length - 1 ? "chute" as const : (p.role === "coeur" ? p.role : "coeur" as const),
  }));
  if (plans.length < 1) throw new ReponseInvalide("Le storyboard reçu n'a aucun plan exploitable.");
  const m = (o.montage ?? {}) as Record<string, unknown>;
  return {
    version: 1,
    type: "video",
    video_source_analysee: videoAnalysee,
    titre: texte(o.titre),
    pourquoi_ca_marche: texte(o.pourquoi_ca_marche),
    concept: texte(o.concept),
    adaptation: texte(o.adaptation),
    duree_totale_s: plans.reduce((s, p) => s + p.duree_s, 0),
    plans,
    montage: {
      rythme: texte(m.rythme),
      transitions: texte(m.transitions),
      musique: texte(m.musique),
      sous_titres: m.sous_titres !== false,
      outil: texte(m.outil, "CapCut ou l'éditeur Instagram"),
    },
    materiel: liste(o.materiel, 8),
    legende_suggeree: texte(o.legende_suggeree),
    hashtags: hashtags(o.hashtags),
  };
}

export function normaliserComposition(brut: unknown): Composition {
  const o = (brut ?? {}) as Record<string, unknown>;
  const images: ImageConseil[] = (Array.isArray(o.images) ? o.images : []).slice(0, 10).map((x, i) => {
    const q = (x ?? {}) as Record<string, unknown>;
    return {
      numero: i + 1,
      cadrage: dans(q.cadrage, CADRAGES, "moyen"),
      angle: dans(q.angle, ANGLES, "face"),
      sujet: texte(q.sujet),
      position_sujet: dans(q.position_sujet, POSITIONS, "centre"),
      lumiere: texte(q.lumiere),
      decor: texte(q.decor),
      pose: texte(q.pose),
      accessoires: liste(q.accessoires, 6),
      a_eviter: texte(q.a_eviter),
    };
  }).filter((x) => x.sujet).map((x, i) => ({ ...x, numero: i + 1 }));
  if (images.length < 1) throw new ReponseInvalide("La composition reçue ne contient aucune image exploitable.");
  return {
    version: 1,
    type: "photo",
    titre: texte(o.titre),
    pourquoi_ca_marche: texte(o.pourquoi_ca_marche),
    images,
    retouche: texte(o.retouche),
    legende_suggeree: texte(o.legende_suggeree),
    hashtags: hashtags(o.hashtags),
  };
}

// ---------- Retrouver le post source dans Business Discovery ----------

// Garde l'identifiant court d'un lien Instagram : /p/ABC/, /reel/ABC/, /tv/ABC/
export function codeCourt(url: string | null | undefined): string | null {
  const m = String(url ?? "").match(/instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

export interface MediaSource {
  permalink?: string;
  media_url?: string;
  thumbnail_url?: string;
  media_type?: string;
  caption?: string;
}

export function trouverMedia(liste: MediaSource[], urlPost: string): MediaSource | null {
  const cible = codeCourt(urlPost);
  if (!cible) return null;
  return liste.find((m) => codeCourt(m.permalink) === cible) ?? null;
}

export function nomCompte(compte: string): string {
  return compte.trim().replace(/^@/, "").replace(/\/+$/, "").split("/").pop() ?? "";
}

// ---------- Réécrire la légende d'un post (bouton « Réécrire » de l'écran Post) ----------

export const CONSIGNES_LEGENDE = {
  plus_court: "Rends-la plus courte : une seule phrase percutante.",
  plus_drole: "Rends-la plus drôle et complice, avec une pointe d'humour.",
  question: "Termine par une question qui donne envie de répondre en commentaire.",
  plus_pro: "Rends-la plus sobre et professionnelle, sans perdre la chaleur.",
} as const;
export type ConsigneLegende = keyof typeof CONSIGNES_LEGENDE;

export const SCHEMA_LEGENDE = {
  type: "object",
  properties: { legende: { type: "string" }, hashtags: { type: "array", items: { type: "string" } } },
  required: ["legende", "hashtags"],
};

export function construirePromptLegende(
  marque: Contexte["marque"], titreIdee: string, actuelle: string, consigne: ConsigneLegende,
): string {
  return [
    "Tu écris des légendes Instagram pour des petites marques. Réécris la légende ci-dessous.",
    `- Marque : ${v(marque.nom_marque)} (${v(marque.activite)}), cible : ${v(marque.cible)}, ton : ${v(marque.ton)}`,
    `- Le post : ${titreIdee}`,
    `- Légende actuelle : ${actuelle || "(vide)"}`,
    `- Consigne : ${CONSIGNES_LEGENDE[consigne]}`,
    "Règles : en français, au tutoiement ou au vouvoiement selon la légende actuelle, 2 phrases maximum, 1 ou 2 emojis maximum, pas de hashtag dans la légende.",
    "« hashtags » : 5 hashtags pertinents pour ce post et cette marque, en minuscules, avec le #.",
  ].join("\n");
}

export function normaliserLegende(brut: unknown): { legende: string; hashtags: string[] } {
  const o = (brut ?? {}) as Record<string, unknown>;
  const legende = texte(o.legende).replace(/\s#[\p{L}\p{N}_]+/gu, "").trim();
  if (!legende) throw new ReponseInvalide("Gemini n'a pas renvoyé de légende.");
  return { legende, hashtags: hashtags(o.hashtags) };
}
