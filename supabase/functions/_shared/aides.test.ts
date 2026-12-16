// Tests de la logique des aides : node --experimental-strip-types supabase/functions/_shared/aides.test.ts
import assert from "node:assert/strict";
import {
  normaliserLegende, construirePromptLegende, normaliserDecoupage, appliquerDecoupage,
  codeCourt, construirePrompt, estVideo, lireJson, nomCompte, normaliserComposition, normaliserStoryboard,
  ReponseInvalide, trouverMedia, type Contexte,
} from "./aides.ts";
import { accents, apostrophes, corrigerAide, corrigerFrancais } from "./francais.ts";

let ok = 0;
const test = (nom: string, f: () => void) => { f(); ok++; console.log("ok  " + nom); };

const ctx: Contexte = {
  idee: { titre: "Lui vs elle : l'échauffement", format: "reel", ambiance: "Humour", pourquoi_proposee: "Très partagé", compte_source: "@run.together", nb_vues: 88000, nb_jaime: 4100 },
  marque: { nom_marque: "Magwear", activite: "Tenues de sport assorties pour couples", cible: "Couples 25-40", ton: "Complice", niche: "Sport en couple", territoire_marque: "Le sport à deux" },
  source: { legende: "Qui gagne ?", a_la_video: true, a_l_image: false },
};

test("format vidéo détecté", () => {
  assert.equal(estVideo("reel"), true); assert.equal(estVideo("Vidéo"), true);
  assert.equal(estVideo("photo"), false); assert.equal(estVideo("carrousel"), false);
});

test("prompt vidéo : contient la marque, l'idée et la consigne vidéo", () => {
  const p = construirePrompt(ctx);
  for (const m of ["Magwear", "Lui vs elle", "88000 vues", "La vidéo du post source est jointe", "1 seul si c'est une prise continue"]) assert.ok(p.includes(m), m);
});

test("prompt sans média : debut_source à null", () => {
  const p = construirePrompt({ ...ctx, source: { legende: null, a_la_video: false, a_l_image: false } });
  assert.ok(p.includes("Aucun média"));
  assert.ok(p.includes("non renseigné"));
});

test("prompt photo : consignes de composition", () => {
  const p = construirePrompt({ ...ctx, idee: { ...ctx.idee, format: "carrousel" } });
  assert.ok(p.includes("3 à 6 pour un carrousel"));
});

test("lireJson : accepte les blocs ```json et le texte autour", () => {
  assert.deepEqual(lireJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(lireJson('Voici : {"a":2} merci'), { a: 2 });
  assert.throws(() => lireJson("pas du json"), ReponseInvalide);
});

const reponseGemini = {
  titre: "Lui vs elle", pourquoi_ca_marche: "Humour en duo", duree_totale_s: 99,
  plans: [
    { numero: 7, debut_source: "0:00", duree_s: 2, cadrage: "large", angle: "face", mouvement: "fixe", figures: [{ label: "Lui", position: "gauche" }, { label: "Elle", position: "droite" }], action: "Côte à côte, regard caméra.", texte_ecran: "Lui vs elle", astuce: null },
    { numero: 2, debut_source: "00:02.5", duree_s: 40, cadrage: "inconnu", angle: "face", mouvement: "fixe", figures: [{ label: "Lui", position: "nulle-part" }], action: "Rotations de bras.", texte_ecran: "", astuce: "Reste sérieux" },
    { numero: 3, duree_s: 3, cadrage: "moyen", figures: "pas une liste", action: "" },
    { numero: 4, debut_source: "0:08", duree_s: "3", cadrage: "gros_plan", angle: "dessus", mouvement: "zoom", figures: [], action: "High five." },
  ],
  montage: { rythme: "Rapide", transitions: "Coupe sèche", musique: "Son tendance", sous_titres: true, outil: "CapCut" },
  materiel: ["Trépied", "", 3], legende_suggeree: "Qui gagne ?", hashtags: ["SportEnCouple", "#Fit Couple"],
};

test("storyboard : nettoyé (numéros, bornes, valeurs inconnues, plan vide retiré, total recalculé)", () => {
  const s = normaliserStoryboard(reponseGemini, true);
  assert.equal(s.plans.length, 3);
  assert.deepEqual(s.plans.map((p) => p.numero), [1, 2, 3]);
  assert.equal(s.plans[1].duree_s, 15);
  assert.equal(s.plans[1].cadrage, "moyen");
  assert.equal(s.plans[1].figures[0].position, "centre");
  assert.equal(s.plans[1].debut_source, "0:02");
  assert.equal(s.plans[1].texte_ecran, null);
  assert.equal(s.plans[2].duree_s, 3);
  assert.equal(s.duree_totale_s, 2 + 15 + 3);
  assert.deepEqual(s.materiel, ["Trépied"]);
  assert.deepEqual(s.hashtags, ["#sportencouple", "#fitcouple"]);
  assert.equal(s.type, "video");
});

test("storyboard sans vidéo analysée : pas de moments dans le Reel source", () => {
  const s = normaliserStoryboard(reponseGemini, false);
  assert.ok(s.plans.every((p) => p.debut_source === null));
  assert.equal(s.video_source_analysee, false);
});

test("storyboard vide : refusé", () => {
  assert.throws(() => normaliserStoryboard({ plans: [] }, true), ReponseInvalide);
  assert.throws(() => normaliserStoryboard(null, true), ReponseInvalide);
});

test("composition : nettoyée", () => {
  const c = normaliserComposition({ titre: "À plat", images: [{ cadrage: "detail", angle: "dessus", sujet: "Les deux tenues", position_sujet: "gauche", lumiere: "Jour", decor: "Fond clair", pose: "À plat", accessoires: ["Gourde"], a_eviter: "Ombres" }, { sujet: "" }], hashtags: ["duo"] });
  assert.equal(c.images.length, 1);
  assert.equal(c.images[0].cadrage, "detail");
  assert.deepEqual(c.hashtags, ["#duo"]);
  assert.throws(() => normaliserComposition({ images: [] }), ReponseInvalide);
});

test("code court et recherche du post source", () => {
  assert.equal(codeCourt("https://www.instagram.com/reel/Cx12_ab-C/"), "Cx12_ab-C");
  assert.equal(codeCourt("https://www.instagram.com/p/DEMO01/"), "DEMO01");
  assert.equal(codeCourt("https://www.instagram.com/duo.fit/reel/AbC/"), "AbC");
  assert.equal(codeCourt("pas un lien"), null);
  const liste = [{ permalink: "https://www.instagram.com/p/XYZ/" }, { permalink: "https://www.instagram.com/reel/ABC/", media_url: "https://cdn/x.mp4" }];
  assert.equal(trouverMedia(liste, "https://instagram.com/reel/ABC")?.media_url, "https://cdn/x.mp4");
  assert.equal(trouverMedia(liste, "https://instagram.com/reel/NOPE/"), null);
});

test("nom du compte source", () => {
  assert.equal(nomCompte("@duo.fit"), "duo.fit");
  assert.equal(nomCompte("https://www.instagram.com/duo.fit/"), "duo.fit");
});


// --- Rôles, titres courts, concept (ajoutés le 14/12) ---
{
  const sb = normaliserStoryboard({
    titre: "T", concept: "Deux tenues, le public vote", adaptation: "On garde le vote, on montre nos tenues",
    pourquoi_ca_marche: "x",
    plans: [
      { duree_s: 3, action: "Montre la tenue A", figures: [{ label: "Lui", position: "gauche" }, { label: "Elle", position: "droite" }] },
      { duree_s: 3, action: "Montre la tenue B", role: "coeur", titre_court: "La tenue B" },
      { duree_s: 3, action: "Demande de voter en commentaire" },
    ],
  }, true);
  assert.equal(sb.concept, "Deux tenues, le public vote");
  assert.equal(sb.plans[0].role, "accroche");
  assert.equal(sb.plans[2].role, "chute");
  assert.equal(sb.plans[1].titre_court, "La tenue B");
  assert.equal(sb.plans[0].titre_court, "Montre la tenue A");
  assert.equal(sb.plans[0].figures.length, 2);
  console.log("ok  rôles, titres courts et concept");
}

// --- Légende réécrite ---
{
  const r = normaliserLegende({ legende: "Le duel de l'échauffement : tu votes pour qui ? #sport", hashtags: ["SportEnCouple", "#tenues", "x y"] });
  assert.equal(r.legende, "Le duel de l'échauffement : tu votes pour qui ?");
  assert.ok(r.hashtags.every((h) => h.startsWith("#")));
  const p = construirePromptLegende({ nom_marque: "Magwear", activite: "Tenues", cible: "Couples", ton: "Complice", niche: null, territoire_marque: null }, "Lui vs elle", "Ancienne", "question");
  assert.ok(p.includes("question qui donne envie"));
  console.log("ok  légende réécrite");
}

const bout = (debut_s: number, fin_s: number, plus = {}) => ({ debut_s, fin_s, camera: 1, agrandi: false, sur: null, x: 0.5, y: 0.5, force: 1, fige: false, noir_et_blanc: false, texte: null, ...plus });
test("découpage : le champagne, une seule caméra = une seule prise avec 3 zooms, l'arrêt et le texte", () => {
  const prises = normaliserDecoupage({ duree_s: 31.1, morceaux: [
    bout(0, 9.3), bout(9.3, 10, { agrandi: true, sur: "Elle", x: 0.66, y: 0.58, force: 1.8 }), bout(10, 13.8),
    bout(13.8, 14.9, { agrandi: true, sur: "Lui", x: 0.35, y: 0.6, force: 1.8 }), bout(14.9, 17), bout(17, 18, { agrandi: true, sur: "Elle", x: 0.66, y: 0.58, force: 1.8 }),
    bout(18, 22.3), bout(22.3, 22.6, { fige: true, noir_et_blanc: true }), bout(22.6, 24.9, { fige: true, noir_et_blanc: true, texte: "LA BOUTIQUE EN LIGNE OUVRE" }),
    bout(24.9, 31.1, { texte: "LA BOUTIQUE EN LIGNE OUVRE" }),
  ] })!;
  assert.equal(prises.length, 1);
  assert.deepEqual(prises[0].effets.map((e) => [e.type, e.sur, e.debut_s, e.fin_s]), [["zoom", "Elle", 9.3, 10], ["zoom", "Lui", 13.8, 14.9], ["zoom", "Elle", 17, 18], ["arret", null, 22.3, 24.9]]);
  // Même si Gemini écrit 3 plans, la créatrice n'en voit qu'un
  const plan = (action: string, texte_ecran: string | null) => ({ duree_s: 9, action, texte_ecran });
  const s = appliquerDecoupage(normaliserStoryboard({ titre: "x", plans: [plan("Installez-vous.", null), plan("Ouvrez.", null), plan("Riez.", "Magwear ouvre")] }, true), prises);
  assert.equal(s.plans.length, 1);
  assert.equal(s.plans[0].duree_s, 31);
  assert.equal(s.plans[0].texte_ecran, null);
  assert.deepEqual(s.plans[0].effets!.map((e) => e.type), ["zoom", "zoom", "zoom", "arret", "texte"]);
  assert.deepEqual([s.plans[0].effets![4].debut_s, s.plans[0].effets![4].texte], [22.6, "Magwear ouvre"]);
});

test("découpage : deux caméras = deux plans, et une réponse vide ne bloque rien", () => {
  const prises = normaliserDecoupage({ morceaux: [bout(0, 3, { texte: "Avant" }), bout(3, 7, { camera: 2 })] })!;
  assert.deepEqual(prises.map((p) => [p.debut_s, p.duree_s, p.effets.length]), [[0, 3, 0], [3, 4, 0]]);
  assert.equal(normaliserDecoupage({}), null);
});

test("accents oubliés : remis quand il n'y a aucun doute", () => {
  assert.equal(corrigerFrancais("Un bijou charge d emotions"), "Un bijou chargé d'émotions");
  assert.equal(accents("Decouvre ma creation, en lumiere naturelle. Idee cadeau pour ta mere"), "Découvre ma création, en lumière naturelle. Idée cadeau pour ta mère");
  // On ne touche pas : Reel, hashtags, comptes, liens, noms propres, sigles, mots ambigus, texte déjà correct
  for (const t of ["Ton Reel en 3 plans", "#creation #idee", "@creation.paris", "www.creation.fr", "Chez Maison Creation", "Le CA du mois", "Il a une cote, ou presque", "Une charge d'émotion", "Créé à la main, déjà prêt"]) assert.equal(accents(t), t);
});

test("aide enregistrée : les textes sont corrigés, pas les réglages ni les hashtags", () => {
  const a = corrigerAide({ type: "video", titre: "Une idee", hashtags: ["#creation"], plans: [{ cadrage: "detail", texte_ecran: "Ma creation", effets: [{ type: "arret" }] }] });
  assert.deepEqual(a, { type: "video", titre: "Une idée", hashtags: ["#creation"], plans: [{ cadrage: "detail", texte_ecran: "Ma création", effets: [{ type: "arret" }] }] });
});

test("apostrophes oubliées : remises, sans toucher au reste", () => {
  assert.equal(apostrophes("Coulisses de l ouverture : L humour et l authenticité, tente d ouvrir, qu elle rit"), "Coulisses de l'ouverture : L'humour et l'authenticité, tente d'ouvrir, qu'elle rit");
  assert.equal(apostrophes("Filme 30 s et pose ton t shirt, il y a"), "Filme 30 s et pose ton t shirt, il y a");
});

test("effets de montage : gardés s'ils sont dans le plan, sinon retirés ; une prise unique peut durer 31 s", () => {
  const s = normaliserStoryboard({
    titre: "Champagne", plans: [{ duree_s: 31, action: "Ouvrez la bouteille", effets: [
      { type: "arret", debut_s: 22, fin_s: 25, noir_et_blanc: true }, { type: "zoom", debut_s: 9, fin_s: 11, sur: "Elle", x: 0.7, y: 1.4, force: 9 },
      { type: "zoom", debut_s: 50, fin_s: 60 }, { type: "texte", debut_s: 22, fin_s: 31, texte: "" }, { type: "explosion", debut_s: 1, fin_s: 3 },
    ] }],
  }, true);
  assert.equal(s.plans[0].duree_s, 31);
  assert.deepEqual(s.plans[0].effets?.map((e) => e.type), ["zoom", "arret"]);
  assert.deepEqual([s.plans[0].effets![0].y, s.plans[0].effets![0].force], [1, 2.2]);
});

test("plan fixe : un storyboard d'un seul plan est accepté", () => {
  const s = normaliserStoryboard({
    titre: "Une seule prise", concept: "Plan fixe face caméra", pourquoi_ca_marche: "Identification", duree_totale_s: 12,
    plans: [{ numero: 1, duree_s: 12, cadrage: "moyen", angle: "face", mouvement: "fixe", action: "Tu parles face caméra du début à la fin", texte_ecran: "Mon secret" }],
  }, true);
  assert.equal(s.plans.length, 1);
  assert.equal(s.plans[0].role, "accroche");
});

console.log(`\n${ok} tests OK`);
