// Tests des réglages du montage : node --experimental-strip-types supabase/functions/_shared/montage.test.ts
import assert from "node:assert/strict";
import { appliquerReglages, normaliserReglages, normaliserRetouche, REGLAGES_DEFAUT } from "./montage.ts";
import { estimerTempo, calerSurTemps, styleDeNiche, transitionsDuStyle, mesurerLumiere, courbesImage, decouperPrise, enveloppes, silences, trouverDecalage, CORRECTION_NEUTRE, STYLES } from "./montage.ts";

let ok = 0;
const test = (nom: string, f: () => void) => { f(); ok++; console.log("ok  " + nom); };

test("réglages vides : valeurs par défaut", () => {
  assert.deepEqual(normaliserReglages({}), REGLAGES_DEFAUT);
  assert.deepEqual(normaliserReglages(null), REGLAGES_DEFAUT);
});

test("valeurs inconnues ou hors bornes corrigées", () => {
  const r = normaliserReglages({ texte: "enorme", couleur: "rose", son_video: 300, plans: [{ numero: 2, vitesse: 9, duree_s: -1 }, { numero: "x" }] });
  assert.equal(r.texte, "moyen");
  assert.equal(r.couleur, REGLAGES_DEFAUT.couleur);
  assert.equal(r.son_video, 100);
  assert.deepEqual(r.plans, [{ numero: 2, vitesse: 2, duree_s: 0.5 }]);
});

test("appliquer : texte changé, plan retiré, ralenti", () => {
  const plans = [
    { texte_ecran: "A", duree_s: 3 },
    { texte_ecran: "B", duree_s: 2 },
    { texte_ecran: "C", duree_s: 2, vitesse: 0.5 },
  ];
  const r = normaliserReglages({ plans: [{ numero: 1, texte_ecran: "Nouveau" }, { numero: 2, retire: true }, { numero: 3, vitesse: 1 }] });
  assert.deepEqual(appliquerReglages(plans, r), [
    { texte_ecran: "Nouveau", duree_s: 3 },
    { texte_ecran: "C", duree_s: 2, vitesse: 1 },
  ]);
});

test("retouche : musique et réponse", () => {
  const x = normaliserRetouche({ reglages: { texte: "grand" }, musique: "  rap motivation ", reponse: "Texte agrandi." });
  assert.equal(x.reglages.texte, "grand");
  assert.equal(x.musique, "rap motivation");
  assert.equal(x.reponse, "Texte agrandi.");
  assert.equal(normaliserRetouche({}).musique, null);
});


test("tempo : un battement toutes les 0,5 s est retrouvé, avec son décalage", () => {
  const pas = 0.01;
  const courbe = Array.from({ length: 1000 }, (_, i) => ((i - 12) % 50 === 0 && i >= 12 ? 1 : 0.05));
  const r = estimerTempo(courbe, pas)!;
  assert.ok(Math.abs(r.periode - 0.5) < 0.011, String(r.periode));
  assert.ok(Math.abs(r.phase - 0.12) < 0.011, String(r.phase));
});

test("calage : les coupes tombent sur les temps, aucun plan trop court", () => {
  const d = calerSurTemps([2.3, 1.8, 0.3, 3], { periode: 0.5, phase: 0 });
  let t = 0;
  for (const x of d) { t += x; assert.ok(Math.abs(t / 0.5 - Math.round(t / 0.5)) < 0.01); assert.ok(x >= 0.6); }
  assert.deepEqual(d, [2.5, 1.5, 1, 2.5]);
});


test("style selon la niche", () => {
  assert.equal(styleDeNiche("Bijoux personnalisés, cadeau pour maman, souvenirs gravés"), "emotion");
  assert.equal(styleDeNiche("Sport en couple, Hyrox, tenues de sport assorties"), "dynamique");
  assert.equal(styleDeNiche("Maquillage et skincare"), "elegant");
  assert.equal(styleDeNiche(null), "dynamique");
  const t = transitionsDuStyle("dynamique", 4);
  assert.deepEqual(t.map((x) => x.type), ["zoom", "coupe", "fouet"]);
  assert.equal(t[1].images, 0);
});

test("lumière : un clip sombre et jaune est éclairci et rééquilibré, un clip correct bouge peu", () => {
  const image = (f: (x: number) => number[]) => Array.from({ length: 2000 }, (_, i) => [...f(i / 1999), 255]).flat();
  const sombre = mesurerLumiere(image((x) => [x * 110, x * 100, x * 84]));
  assert.ok(sombre.gamma < 1 && sombre.blanc <= 0.8);
  assert.ok(sombre.gains[2] > 1 && sombre.gains[0] < 1);
  const bon = mesurerLumiere(image((x) => [x * 255, x * 255, x * 255]));
  assert.ok(Math.abs(bon.gamma - 1) < 0.15);
  assert.deepEqual(bon.gains, [1, 1, 1]);
  assert.deepEqual(mesurerLumiere([]), CORRECTION_NEUTRE);
});

test("courbes : toujours croissantes, sans changement si rien à corriger", () => {
  assert.equal(courbesImage(CORRECTION_NEUTRE, null)[0][16], 0.5);
  for (const s of Object.values(STYLES)) for (const c of courbesImage(CORRECTION_NEUTRE, s.image)) {
    for (let i = 1; i < c.length; i++) assert.ok(c[i] >= c[i - 1] - 0.002);
  }
});

const effet = (type: "zoom" | "arret" | "texte", debut_s: number, fin_s: number, plus = {}) =>
  ({ type, debut_s, fin_s, sur: null, x: 0.5, y: 0.5, force: 1.6, noir_et_blanc: false, texte: null, ...plus });
const champagne = {
  src: "prise.mp4", texte_ecran: null, duree_s: 30,
  effets: [effet("zoom", 9, 11, { x: 0.7 }), effet("zoom", 17, 19, { x: 0.3 }), effet("arret", 22, 25, { noir_et_blanc: true }), effet("texte", 22, 30, { texte: "La boutique ouvre" })],
};

test("une prise, des effets : le champagne devient des morceaux qui se suivent", () => {
  const m = decouperPrise(champagne) as Extract<ReturnType<typeof decouperPrise>[number], { prise: true }>[];
  assert.deepEqual(m.map((x) => x.duree_s), [9, 2, 6, 2, 3, 3, 5]);
  assert.deepEqual(m.map((x) => x.debut_s), [0, 9, 11, 17, 19, 22, 22]); // après l'arrêt, le clip reprend où il s'est figé
  assert.deepEqual(m.map((x) => x.recadrage?.x ?? null), [null, 0.7, null, 0.3, null, null, null]);
  assert.deepEqual(m.map((x) => x.fige), [false, false, false, false, false, true, false]);
  assert.deepEqual(m.map((x) => x.texte_pose), [false, false, false, false, false, false, true]); // le texte ne se ré-anime pas
});

test("une prise plus courte que l'original : tout se resserre, on ne dépasse jamais le clip", () => {
  const m = decouperPrise(champagne, 13.55) as Extract<ReturnType<typeof decouperPrise>[number], { prise: true }>[];
  assert.ok(Math.abs(m.reduce((s, x) => s + x.duree_s, 0) - 15) < 0.05);
  for (const x of m) assert.ok(x.debut_s + (x.fige ? 0 : x.duree_s) <= 13.56);
});

test("sans effet : le plan ne change pas ; retouche du texte : il reste à sa place", () => {
  const simple = { texte_ecran: "a", duree_s: 3 };
  assert.deepEqual(decouperPrise(simple), [simple]);
  const [r] = appliquerReglages([champagne], normaliserReglages({ plans: [{ numero: 1, texte_ecran: "Ouverture jeudi" }] }));
  assert.equal(r.texte_ecran, null);
  assert.equal(r.effets.find((e) => e.type === "texte")?.texte, "Ouverture jeudi");
});

// Une fausse musique : des notes, des coups, et deux arrêts (de 3 à 4,5 s, de 9 à 10 s)
const TAUX = 8000;
let graine = 7;
const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647 - 0.5;
const notes = Array.from({ length: 80 }, () => [150 + Math.abs(hasard()) * 900, 0.4 + Math.abs(hasard())]);
const faux = (t: number) => {
  if (t < 0 || t > 16 || (t > 3 && t < 4.5) || (t > 9 && t < 10)) return 0;
  const i = Math.floor(t / 0.23), u = t - i * 0.23;
  return Math.sin(2 * Math.PI * notes[i][0] * t) * notes[i][1] * Math.exp(-u * 9);
};
const original = Array.from({ length: 16 * TAUX }, (_, i) => faux(i / TAUX) * 0.4 + hasard() * 0.002);

test("son : les arrêts de la musique sont repérés", () => {
  const s = silences(enveloppes(original, TAUX));
  assert.equal(s.length, 2);
  assert.ok(Math.abs(s[0].debut_s - 3) < 0.3 && Math.abs(s[0].fin_s - 4.5) < 0.3 && Math.abs(s[1].debut_s - 9) < 0.3);
});

test("son : musique lancée 4,3 s après le début de la prise, faible et dans le bruit : retrouvée", () => {
  const clip = Array.from({ length: 22 * TAUX }, (_, i) => faux(i / TAUX - 4.3) * 0.12 + hasard() * 0.05);
  const d = trouverDecalage(enveloppes(clip, TAUX), enveloppes(original, TAUX));
  assert.ok(d !== null && Math.abs(d - 4.3) < 0.05, String(d));
});

test("son : sans la musique dans la prise, on ne devine pas", () => {
  const clip = Array.from({ length: 22 * TAUX }, (_, i) => hasard() * (0.1 + 0.1 * Math.abs(Math.sin(i / 9000))));
  assert.equal(trouverDecalage(enveloppes(clip, TAUX), enveloppes(original, TAUX)), null);
});

test("prise jouée sur le son mais coupée en route : les coupes se resserrent, elles ne disparaissent pas", () => {
  const entiere = decouperPrise(champagne, 40, null, true), courte = decouperPrise(champagne, 8, null, true) as Extract<ReturnType<typeof decouperPrise>[number], { prise: true }>[];
  assert.equal(courte.length, entiere.length);
  assert.ok(courte.some((x) => x.recadrage) && courte.some((x) => x.fige));
  assert.ok(courte.every((x) => x.debut_s <= 8));
});
test("prise jouée sur le son : rien ne se décale, même après l'arrêt sur image", () => {
  const m = decouperPrise({ ...champagne, debut_s: 4 }, 40, null, true) as Extract<ReturnType<typeof decouperPrise>[number], { prise: true }>[];
  let t = 0;
  for (const x of m) { assert.equal(x.debut_s, 4 + t); t += x.duree_s; }
  assert.equal(t, 30);
  const court = decouperPrise({ ...champagne, debut_s: 4 }, 24.05, null, true);
  assert.ok(Math.abs(court.reduce((s, x) => s + x.duree_s, 0) - 20) < 0.01);
});

console.log(`\n${ok} tests de montage OK`);
