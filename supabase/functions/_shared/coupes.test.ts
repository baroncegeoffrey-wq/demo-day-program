// node --experimental-strip-types supabase/functions/_shared/coupes.test.ts
import assert from "node:assert/strict";
import { couperIci, normaliserCoupes, normaliserPassages, partagerDuree, passagesEnPlans } from "./coupes.ts";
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
console.log(`${n} tests de coupes OK`);
