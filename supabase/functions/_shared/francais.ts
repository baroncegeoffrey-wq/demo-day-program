// Les textes écrits par Gemini, remis en bon français : apostrophes et accents oubliés.
// Les petits modèles (utilisés quand le quota du jour est épuisé) en oublient plus souvent.
//
// Exemple avec Léa : « Un bijou charge d emotions » devient « Un bijou chargé d'émotions ».

export const REGLE_FRANCAIS = "- IMPORTANT, l'orthographe : écris TOUS les textes en français correct, avec tous les accents (é, è, ê, à, ù, ç, ô, î) et toutes les apostrophes, y compris dans les titres. Écris « Un bijou chargé d'émotions », jamais « Un bijou charge d'emotions ». Relis chaque champ avant de répondre. Seuls les hashtags restent sans accent.";

// « l humour » devient « l'humour » (mais « 30 s et » ne change pas)
export const apostrophes = (t: string) => t.replace(/(^|[\s«(])(?<!\d\s)([ldjmtsnc]|qu) (?=[aeiouyhàâéèêëîïôùûœ])/giu, "$1$2'");

// Seulement des mots qui n'existent pas sans accent en français : aucun risque de changer le sens.
// Pas de « a/à », « ou/où », « cote/côté », « presente/présenté » : là, il faut comprendre la phrase.
// Pas de « reel » (le Reel d'Instagram) ni « meme » (un mème) non plus.
const MOTS = `émotion émotions émotionnel émotionnelle création créations créatif créative créateur créatrice créateurs créatrices créer
beauté idée idées vidéo vidéos étés déjà très après être tête têtes fête fêtes rêve rêves vérité qualité qualités réalité
série séries première premières dernière dernières lumière lumières matière matières manière manières pièce pièces modèle modèles
découvre découvrez découvrir découverte découvertes décor décors détail détails défi défis début derrière différent différente différents différentes
élégant élégante élégance énergie énergies équipe étape étapes étoile étoiles écran écrans éclat éclats éternel éternelle événement événements
frère frères mère mères père pères intérieur extérieur mystère numéro préparer préparation présentation présentations prénom prénoms
précieux précieuse précieuses rentrée réponse réponses résultat résultats réussir réussite révéler sélection soirée soirées journée journées année années
spécialement stratégie séance séances santé scène scènes bientôt voilà étincelle étincelles étincelant étincelante Noël légèreté léger légère légers légères
délicat délicate délicatesse sincérité féminité authenticité complicité personnalité nouveauté nouveautés intimité simplicité créativité intensité
célébrer célébration mémoire bébé bébés médaille médailles téléphone téléphones trépied musée théâtre poésie poétique
fenêtre fenêtres plutôt contrôle sûrement goût goûts août ça arrêter arrêt connaît plaît naît reconnaître maîtrise façon façons leçon leçons
français française garçon garçons reçu reçois commençons commerçant commerçante élément éléments écrire écriture écoute écouter évidemment
éphémère unité générosité générations génération régulièrement particulièrement légende légendes bonté fidélité liberté félicité sécurité`.split(/\s+/).filter(Boolean);

const nu = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const PAR_MOT = new Map(MOTS.map((m) => [nu(m).toLowerCase(), m.toLowerCase()] as const).filter(([s, m]) => s !== m));

// Les mots des hashtags, des comptes et des liens ne bougent pas. Une majuscule en cours de phrase non plus : c'est un nom
// (« la marque Creation Paris »). Exception : le début de la phrase.
export function accents(t: string): string {
  return t
    .replace(/(?<![\p{L}\p{N}#@_./-])\p{L}+(?![\p{L}\p{N}_@]|[./]\p{L})/gu, (mot, i: number) => {
      const bon = PAR_MOT.get(mot.toLowerCase());
      if (!bon || mot === mot.toUpperCase() && mot.length > 1) return mot;
      if (mot[0] === mot[0].toLowerCase()) return bon;
      const avant = t.slice(0, i).trimEnd();
      return !avant || /[.!?:«"(\n]$/.test(avant) || nu(bon) === "noel" ? bon[0].toUpperCase() + bon.slice(1) : mot;
    })
    .replace(/(?<!\b(?:une|la|en|cette|sa|ta) )\bcharge(e?s?) d'(émotion|amour|histoire|souvenir|sens)/giu, (_m, fin: string, mot: string) => `chargé${fin} d'${mot}`)
    .replace(/\b(grace) (a|à|au|aux)(?=\s)/gu, (_m, _g, a: string) => `grâce ${a === "a" ? "à" : a}`)
    .replace(/\bjusqu'a(?=\s)/gu, "jusqu'à");
}

export const corrigerFrancais = (t: string) => accents(apostrophes(t));

// Corrige les textes d'une aide déjà enregistrée, sans toucher aux réglages (« cadrage », « type »...) ni aux hashtags
const CHAMPS = new Set(["titre", "titre_court", "pourquoi_ca_marche", "concept", "adaptation", "action", "texte_ecran", "texte", "astuce", "label", "sur",
  "rythme", "transitions", "musique", "materiel", "legende_suggeree", "sujet", "lumiere", "decor", "pose", "accessoires", "a_eviter", "retouche"]);
export function corrigerAide<T>(x: T, champ = ""): T {
  if (typeof x === "string") return (CHAMPS.has(champ) ? corrigerFrancais(x) : x) as T;
  if (Array.isArray(x)) return x.map((e) => corrigerAide(e, champ)) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, corrigerAide(v, k)])) as T;
  return x;
}
