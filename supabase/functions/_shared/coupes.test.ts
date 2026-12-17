// node --experimental-strip-types supabase/functions/_shared/coupes.test.ts
import assert from "node:assert/strict";
import { associer, couperIci, normaliserCoupes, normaliserPassages, normaliserRythme, partagerDuree, passagesEnPlans } from "./coupes.ts";
let n = 0;
const test = (nom: string, f: () => void) => { try { f(); n++; } catch (e) { console.error("✗", nom); throw e; } };
const trois = [{ debut_s: 1, fin_s: 11, nom: "Squats", garde: true }, { debut_s: 14, fin_s: 25, nom: "Burpees", garde: true }, { debut_s: 29, fin_s: 39, nom: "Fentes", garde: true }];
const plan = { src: "prise.mp4", type: "video" as const, duree_s: 15, texte_ecran: "3 exos", effets: [{ type: "zoom" }] };

test("trois exercices : trois plans, sans les temps morts, dans la durée du Reel", () => {
  const p = passagesEnPlans(plan, trois);
  assert.equal(p.length, 3);
  assert.ok(Math.abs(p.reduce((s, x) => s + x.duree_s, 0) - 15) < 0.1);
  p.forEach((x, i) => { assert.ok(x.debut_s >= trois[i].debut_s); assert.ok(x.debut_s + x.duree_s <= trois[i].fin_s + 0.02); assert.equal(x.effets, undefined); });
  assert.deepEqual(p.map((x) => x.role), ["accroche", "coeur", "chute"]);
  assert.deepEqual(p.map((x) => x.texte_ecran), ["3 exos", null, null]);
});
test("un passage enlevé ne sort pas, et le calage sur la musique ne déborde jamais du passage", () => {
  const p = passagesEnPlans({ ...plan, duree_s: 100 }, trois.map((x, i) => ({ ...x, garde: i !== 1 })), (d) => d.map((x) => x + 2));
  assert.equal(p.length, 2);
  assert.ok(p[0].debut_s + p[0].duree_s <= 11.02);
});
test("partage : les courts restent entiers", () => assert.deepEqual(partagerDuree([12, 3, 12], 15), [6, 3, 6]));
test("réponse de l'IA remise au propre", () => {
  const p = normaliserPassages({ passages: [{ debut_s: 14, fin_s: 99, nom: "B" }, { debut_s: 0, fin_s: 15, nom: " A " }, { debut_s: "x", fin_s: 3 }, { debut_s: 20, fin_s: 20.2, nom: "C" }] }, 30);
  assert.deepEqual(p.map((x) => [x.nom, x.debut_s, x.fin_s]), [["A", 0, 15], ["B", 15, 30]]);
  assert.deepEqual(normaliserPassages(null), []);
  assert.equal(normaliserCoupes({ passages: [] }), undefined);
});
test("couper ici : à la main, sans l'IA", () => {
  const a = couperIci([], 10, 30), b = couperIci(a, 20, 30);
  assert.deepEqual(b.map((x) => [x.debut_s, x.fin_s]), [[0, 10], [10, 20], [20, 30]]);
  assert.equal(couperIci(b, 10.2, 30), b); // trop près d'une coupe : rien ne change
});
const total = (p: { duree_s: number }[]) => p.reduce((s, x) => s + x.duree_s, 0);
test("le rythme de l'original : 6 créneaux, 3 exercices, dans l'ordre, sans en oublier", () => {
  const rythme = [3, 2, 4, 2, 5, 3].map((duree_s, i) => ({ duree_s, energie: ([1, 3, 2, 3, 2, 1] as const)[i] }));
  const p = passagesEnPlans({ ...plan, duree_s: 19 }, trois, undefined, { rythme });
  assert.deepEqual(p.map((x) => x.duree_s), [3, 2, 4, 2, 5, 3]);
  assert.ok(Math.abs(total(p) - 19) < 0.1);
  for (const e of trois) assert.ok(p.some((x) => x.debut_s >= e.debut_s && x.debut_s + x.duree_s <= e.fin_s + 0.02), e.nom);
  for (let i = 1; i < p.length; i++) assert.ok(p[i].debut_s >= p[i - 1].debut_s + p[i - 1].duree_s - 0.02); // rien en double
  assert.ok(p[p.length - 1].debut_s >= 29); // la fin de la vidéo est utilisée
});
test("l'énergie décide : le créneau intense va à l'exercice intense", () => {
  const r = associer([20, 20], [1, 3], [{ duree_s: 3, energie: 1 }, { duree_s: 3, energie: 3 }, { duree_s: 3, energie: 3 }]);
  assert.deepEqual(r.map((x) => x.passage), [0, 1, 1]);
});
test("plus d'exercices que de créneaux : chacun a sa place", () => {
  const r = associer([5, 5, 5, 5], [2, 2, 2, 2], [{ duree_s: 8, energie: 2 }, { duree_s: 4, energie: 2 }]);
  assert.deepEqual(r.map((x) => x.passage), [0, 1, 2, 3]);
  assert.equal(total(r), 12);
});
test("tout garder : 43 s de vidéo, les 31 s utiles en entier", () => assert.equal(total(passagesEnPlans(plan, trois, undefined, { rythme: [{ duree_s: 3, energie: 1 }, { duree_s: 4, energie: 2 }], duree: "tout" })), 31));
test("au hasard, 2000 fois : jamais hors d'un passage, toujours dans l'ordre, aucun exercice oublié", () => {
  let g = 7; const h = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 2000; k++) {
    let t = h() * 3;
    const ps = Array.from({ length: 1 + Math.floor(h() * 12) }, (_, i) => { const a = t, b = a + 0.8 + h() * 10; t = b + h() * 4; return { debut_s: a, fin_s: b, nom: `${i}`, garde: true, energie: (1 + Math.floor(h() * 3)) as 1 | 2 | 3 }; });
    const rythme = Array.from({ length: 2 + Math.floor(h() * 18) }, () => ({ duree_s: 0.6 + h() * 5, energie: (1 + Math.floor(h() * 3)) as 1 | 2 | 3 }));
    const p = passagesEnPlans(plan, ps, (d) => d.map((x) => x + (h() - 0.5) * 0.4), { rythme });
    const vus = new Set(p.map((x) => ps.findIndex((e) => x.debut_s >= e.debut_s - 0.02 && x.debut_s + x.duree_s <= e.fin_s + 0.03)));
    assert.ok(!vus.has(-1)); assert.equal(vus.size, ps.length);
    for (let i = 1; i < p.length; i++) assert.ok(p[i].debut_s >= p[i - 1].debut_s + p[i - 1].duree_s - 0.03);
    assert.ok(p.every((x) => x.duree_s >= 0.4));
  }
});
test("rythme remis au propre, et gardé dans les réglages", () => {
  assert.deepEqual(normaliserRythme({ passages: [{ debut_s: 0, fin_s: 3, energie: 1 }, { debut_s: 3, fin_s: 3.2, energie: 3 }, { debut_s: 3.2, fin_s: 6, energie: 9 }] }), [{ duree_s: 3.2, energie: 1 }, { duree_s: 2.8, energie: 2 }]);
  assert.deepEqual(normaliserRythme({ passages: [{ debut_s: 0, fin_s: 19 }] }), []);
  const c = normaliserCoupes({ clip: "a", passages: trois, duree: "tout", rythme: [{ duree_s: 2, energie: 3 }, { duree_s: 3, energie: 1 }] });
  assert.equal(c?.duree, "tout"); assert.equal(c?.rythme?.length, 2);
});
console.log(`${n} tests de coupes OK`);
