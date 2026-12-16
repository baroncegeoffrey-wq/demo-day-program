// Tests de « Trouve ma niche » : node --experimental-strip-types supabase/functions/_shared/niche.test.ts
import assert from "node:assert/strict";
import { choisirComptes, construirePromptNiche, nettoyerCompte, normaliserNiche } from "./niche.ts";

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

test("choix : comptes actifs, sans soi-même, 8 au plus", () => {
  const v = Array.from({ length: 12 }, (_, i) => ({ compte: `c${i}`, abonnes: 1000, nb_posts: i < 2 ? 3 : 50, raison: "" }));
  const c = choisirComptes([{ compte: "moi", abonnes: 1, nb_posts: 99, raison: "" }, ...v], "moi");
  assert.equal(c.length, 8);
  assert.ok(!c.some((x) => x.compte === "moi" || x.compte === "c0"));
});

test("choix : mélange des tailles, 2 gros au plus quand il y a mieux", () => {
  const g = (n: string, a: number) => ({ compte: n, abonnes: a, nb_posts: 50, raison: "" });
  const v = [g("gymshark", 8_900_000), g("lulu", 5_000_000), g("alo", 4_000_000), g("nike", 9_000_000), g("gros5", 1_000_000),
    g("m1", 80_000), g("m2", 50_000), g("m3", 120_000), g("p1", 4_000), g("p2", 12_000), g("p3", 900), g("p4", 2_000)];
  const c = choisirComptes(v, null).map((x) => x.compte);
  assert.equal(c.length, 8);
  assert.deepEqual(c, ["p1", "p2", "p3", "m1", "m2", "m3", "gymshark", "lulu"]);
  const seulsGros = choisirComptes([g("a", 1e6), g("b", 2e6), g("c", 3e6)], null);
  assert.equal(seulsGros.length, 3);
});

test("prompt : compte illisible géré", () => {
  assert.ok(construirePromptNiche(null, "Je fais des bougies").includes("Compte non lisible"));
});

console.log(`\n${ok} tests de niche OK`);
