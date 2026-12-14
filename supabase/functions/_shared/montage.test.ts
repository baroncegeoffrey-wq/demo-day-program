// Tests des réglages du montage : node --experimental-strip-types supabase/functions/_shared/montage.test.ts
import assert from "node:assert/strict";
import { appliquerReglages, normaliserReglages, normaliserRetouche, REGLAGES_DEFAUT } from "./montage.ts";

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

console.log(`\n${ok} tests de montage OK`);
