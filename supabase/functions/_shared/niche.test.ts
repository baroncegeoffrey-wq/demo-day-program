// Tests de « Trouve ma niche » : node --experimental-strip-types supabase/functions/_shared/niche.test.ts
import assert from "node:assert/strict";
import { choisirComptes, construirePromptNiche, nettoyerCompte, normaliserNiche, seuilAbonnes } from "./niche.ts";

let ok = 0;
const test = (nom: string, f: () => void) => { f(); ok++; console.log("ok  " + nom); };

test("noms de comptes nettoyés", () => {
  assert.equal(nettoyerCompte("@Atelier.Lea"), "atelier.lea");
  assert.equal(nettoyerCompte("https://www.instagram.com/gymshark/"), "gymshark");
  assert.equal(nettoyerCompte("pas un compte !"), null);
});

test("analyse : doublons et comptes invalides retirés", () => {
  const a = normaliserNiche({ niche: "céramique", candidats: [{ compte: "@a_b", raison: "x" }, { compte: "a_b" }, { compte: "nul nul" }] });
  assert.equal(a.niche, "céramique");
  assert.deepEqual(a.candidats.map((c) => c.compte), ["a_b"]);
  assert.equal(normaliserNiche({}).niche, "à préciser");
});

const g = (n: string, a: number, posts = 50) => ({ compte: n, abonnes: a, nb_posts: posts, raison: "" });

test("choix : comptes actifs, sans soi-même, 12 au plus", () => {
  const v = Array.from({ length: 16 }, (_, i) => g(`c${i}`, 50_000, i < 2 ? 3 : 50));
  const c = choisirComptes([g("moi", 900_000), ...v], "moi");
  assert.equal(c.length, 12);
  assert.ok(!c.some((x) => x.compte === "moi" || x.compte === "c0" || x.compte === "c1"));
});

test("seuil : 1 000 abonnés au moins pour un petit compte", () => {
  // Léa, 2 400 abonnés : seuil 1 000
  assert.equal(seuilAbonnes(2400), 1000);
  const c = choisirComptes([g("a", 999), g("b", 1000), g("c", 5000), g("d", 40_000)], null, 2400).map((x) => x.compte);
  assert.deepEqual(c.sort(), ["b", "c", "d"]);
});

test("seuil : 5 % de ses abonnés pour un gros compte", () => {
  // Naali, 138 000 abonnés : seuil 6 900. @atelier_cabanon (124), @maison_fika (417), @respire (513) sont écartés.
  assert.equal(seuilAbonnes(138_000), 6900);
  const v = [g("atelier_cabanon", 124), g("maison_fika", 417), g("respire", 513), g("moyen1", 6900), g("moyen2", 80_000), g("gros1", 500_000), g("petit", 6899)];
  const c = choisirComptes(v, "naali_fr", 138_000).map((x) => x.compte);
  assert.deepEqual(c.sort(), ["gros1", "moyen1", "moyen2"]);
});

test("moins de 3 comptes au-dessus du seuil : on garde les 3 plus gros", () => {
  const c = choisirComptes([g("a", 124), g("b", 417), g("c", 513), g("d", 50), g("e", 20_000)], null, 138_000).map((x) => x.compte);
  assert.deepEqual(c.sort(), ["b", "c", "e"]);
  assert.equal(choisirComptes([g("a", 124)], null, 138_000).length, 1);
});

test("choix : surtout des moyens et des gros", () => {
  const v = [...Array.from({ length: 6 }, (_, i) => g(`p${i}`, 5_000)), ...Array.from({ length: 6 }, (_, i) => g(`m${i}`, 50_000)),
    ...Array.from({ length: 6 }, (_, i) => g(`g${i}`, 1_000_000))];
  const c = choisirComptes(v, null, 2400).map((x) => x.compte);
  assert.equal(c.length, 12);
  assert.equal(c.filter((x) => x.startsWith("m")).length, 6);
  assert.equal(c.filter((x) => x.startsWith("g")).length, 4);
  assert.equal(c.filter((x) => x.startsWith("p")).length, 2);
});

test("prompt : 30 comptes réels, face caméra, la phrase de correction gardée", () => {
  const p = construirePromptNiche(null, "CORRECTION : je vends des tisanes");
  assert.ok(p.includes("30 comptes") && p.includes("EXISTENT VRAIMENT") && p.includes("face caméra") && p.includes("je vends des tisanes"));
  const beaucoup = normaliserNiche({ candidats: Array.from({ length: 40 }, (_, i) => ({ compte: `compte_${i}` })) });
  assert.equal(beaucoup.candidats.length, 30);
});

test("prompt : compte illisible géré", () => {
  assert.ok(construirePromptNiche(null, "Je fais des bougies").includes("Compte non lisible"));
});

console.log(`\n${ok} tests de niche OK`);
