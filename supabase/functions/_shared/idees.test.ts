// Tests de la recherche d'idées : node --experimental-strip-types supabase/functions/_shared/idees.test.ts
import assert from "node:assert/strict";
import { estNonReproductible, appliquerTri, choisirIdees, limiterParCompte, nbVerdicts, chiffre, construirePromptTri, formatDuMedia, lundiDe, mediane, nbIdees, titreDepuisLegende, type CompteBD } from "./idees.ts";

let ok = 0;
const test = (nom: string, f: () => void) => { f(); ok++; console.log("ok  " + nom); };
const maintenant = new Date("2026-12-14T10:00:00Z");

const reel = (code: string, vues: number, legende = "Lui vs elle", jours = 5) => ({
  permalink: `https://www.instagram.com/reel/${code}/`, caption: legende, media_type: "VIDEO", media_product_type: "REELS", media_url: `https://cdn/${code}.mp4`,
  view_count: vues, like_count: Math.round(vues / 20), comments_count: 10,
  timestamp: new Date(maintenant.getTime() - jours * 86_400_000).toISOString(),
});

test("format", () => {
  assert.equal(formatDuMedia({ media_product_type: "REELS", media_type: "VIDEO" }), "reel");
  assert.equal(formatDuMedia({ media_type: "CAROUSEL_ALBUM" }), "carrousel");
  assert.equal(formatDuMedia({ media_type: "IMAGE" }), "photo");
});

test("lundi de la semaine", () => {
  assert.equal(lundiDe(new Date("2026-12-14T10:00:00Z")), "2026-12-14"); // lundi
  assert.equal(lundiDe(new Date("2026-12-20T10:00:00Z")), "2026-12-14"); // dimanche
  assert.equal(lundiDe(new Date("2026-12-16T10:00:00Z")), "2026-12-14");
});

test("médiane", () => {
  assert.equal(mediane([3, 1, 2]), 2);
  assert.equal(mediane([1, 2, 3, 4]), 2.5);
  assert.equal(mediane([]), 0);
});

test("titre : première ligne, sans hashtags ni mentions", () => {
  assert.equal(titreDepuisLegende("Leg day à deux 💪 #couple @duo\nla suite", "reel", "x"), "Leg day à deux 💪");
  assert.equal(titreDepuisLegende("#fit #gym", "photo", "gymshark"), "Photo de @gymshark");
  assert.ok(titreDepuisLegende("a ".repeat(80), "reel", "x").endsWith("…"));
});

test("chiffres lisibles", () => {
  assert.equal(chiffre(88000), "88 k"); assert.equal(chiffre(1250000), "1,3 M"); assert.equal(chiffre(420), "420");
});

test("garde les posts au-dessus de la moyenne, les meilleurs d'abord", () => {
  const comptes: CompteBD[] = [{ username: "gymshark", media: [reel("A", 1000), reel("B", 1000), reel("C", 5000), reel("D", 2000), reel("E", 100)] }];
  const r = choisirIdees(comptes, { nb: 10, maxParCompte: 10, maintenant, reelsSeulement: false });
  assert.deepEqual(r.map((i) => i.url_post.split("/")[4]), ["C", "D", "A", "B"]);
  assert.equal(r[0].compte_source, "@gymshark");
  assert.equal(r[0].nb_vues, 5000);
  assert.ok(r[0].pourquoi_proposee.includes("5 k vues chez @gymshark, 5,0 fois sa moyenne"));
});

test("limite par compte, mélange des comptes, nombre total", () => {
  const comptes: CompteBD[] = [
    { username: "a", media: [reel("A1", 100), reel("A2", 900), reel("A3", 800), reel("A4", 700), reel("A5", 600)] },
    { username: "b", media: [reel("B1", 100), reel("B2", 300), reel("B3", 300)] },
  ];
  const r = choisirIdees(comptes, { nb: 4, maxParCompte: 2, maintenant, reelsSeulement: false });
  assert.equal(r.length, 4);
  assert.equal(r.filter((i) => i.compte_source === "@a").length, 2);
  assert.equal(r.filter((i) => i.compte_source === "@b").length, 2);
});

test("ignore les posts trop vieux et ceux sans lien", () => {
  const comptes: CompteBD[] = [{ username: "a", media: [reel("V", 9000, "x", 400), reel("N", 1000), reel("M", 1000), { ...reel("X", 5000), permalink: undefined }] }];
  const r = choisirIdees(comptes, { nb: 10, maintenant, reelsSeulement: false });
  assert.ok(!r.some((i) => i.url_post.includes("/V/")));
  assert.equal(r.length, 2);
});

test("photos : mesure en interactions", () => {
  const photo = (code: string, j: number) => ({ permalink: `https://www.instagram.com/p/${code}/`, media_type: "IMAGE", like_count: j, comments_count: 0, caption: "Matching set" });
  const r = choisirIdees([{ username: "skims", media: [photo("P1", 100), photo("P2", 300), photo("P3", 200)] }], { nb: 5, maintenant, reelsSeulement: false });
  assert.equal(r[0].format, "photo");
  assert.equal(r[0].nb_vues, null);
  assert.ok(r[0].pourquoi_proposee.includes("interactions"));
});

test("nombre d'idées selon le rythme", () => {
  assert.equal(nbIdees(1), 15); assert.equal(nbIdees(3), 15); assert.equal(nbIdees(5), 15); assert.equal(nbIdees(6), 18);
  assert.equal(nbIdees(7), 21); assert.equal(nbIdees(null), 15);
});

test("4 idées au plus par compte, par défaut", () => {
  // 10 Reels qui font tous mieux que la médiane d'un compte (les 5 premiers bas tirent la médiane vers le bas)
  const media = [...Array.from({ length: 5 }, (_, i) => reel(`bas${i}`, 100)), ...Array.from({ length: 10 }, (_, i) => reel(`haut${i}`, 1000 + i))];
  assert.equal(choisirIdees([{ username: "a", media }], { nb: 20, maintenant }).length, 4);
  assert.equal(choisirIdees([{ username: "a", media }], { nb: 20, maintenant, maxParCompte: 7 }).length, 7);
});

test("liste finale : 4 idées au plus par compte, Reels et photos compris, ordre gardé", () => {
  const i = (compte: string, n: number) => ({ compte_source: compte, url_post: `${compte}${n}` });
  const l = [i("@aurelie", 1), i("@aurelie", 2), i("@b", 1), i("@aurelie", 3), i("@aurelie", 4), i("@aurelie", 5), i("@b", 2), i("@aurelie", 6)];
  assert.deepEqual(limiterParCompte(l).map((x) => x.url_post), ["@aurelie1", "@aurelie2", "@b1", "@aurelie3", "@aurelie4", "@b2"]);
});

test("les posts déjà gardés ou écartés sont exclus avant le choix : leurs places vont à des idées nouvelles", () => {
  const media = [reel("bas1", 100), reel("bas2", 100), reel("TOP1", 5000), reel("TOP2", 4000), reel("NEUF", 900)];
  const sans = choisirIdees([{ username: "a", media }], { nb: 2, maintenant }).map((x) => x.url_post.split("/").at(-2));
  assert.deepEqual(sans, ["TOP1", "TOP2"]);
  const exclure = new Set(["https://www.instagram.com/reel/TOP1/", "https://www.instagram.com/reel/TOP2/"]);
  const avec = choisirIdees([{ username: "a", media }], { nb: 2, maintenant, exclure }).map((x) => x.url_post.split("/").at(-2));
  assert.ok(avec.includes("NEUF") && !avec.includes("TOP1") && !avec.includes("TOP2"));
});

console.log(`\n${ok} tests OK`);

test("tri Gemini : on écarte le non reproductible, on réécrit titre et raison", () => {
  const c = (u: string, t: string) => ({ url_post: u, compte_source: "@a", format: "reel" as const, nb_jaime: 1, nb_vues: 100, titre: t, pourquoi_proposee: "100 vues chez @a, 3,0 fois sa moyenne", score: 3, legende: t });
  const candidats = [c("u1", "Khloé teste nos leggings"), c("u2", "Hot or not with fabletics"), c("u3", "Leg day")];
  const r = appliquerTri(candidats, { idees: [
    { url_post: "u1", reproductible: false, titre: "x", pourquoi: "célébrité" },
    { url_post: "u2", reproductible: true, titre: "Hot or not : 2 tenues, ta communauté vote", pourquoi: "Le vote fait commenter" },
  ] }, 5);
  assert.equal(r.length, 1);
  assert.equal(r[0].titre, "Hot or not : 2 tenues, ta communauté vote");
  assert.ok(r[0].pourquoi_proposee.startsWith("Le vote fait commenter. 100 vues"));
  assert.ok(r[0].pourquoi_proposee.includes("3,0 fois sa moyenne"));
  assert.ok(!r.some((x) => x.url_post === "u3")); // pas de verdict : pas proposée
  assert.ok(!("legende" in r[0]));
  assert.ok(construirePromptTri(candidats, { nom_marque: "Magwear", activite: null, cible: null, ton: null, niche: "Sport en couple" }).includes("Magwear"));
  assert.ok(construirePromptTri(candidats, { nom_marque: "Magwear", activite: null, cible: null, ton: null, niche: "Sport en couple" }).includes("AVEC tous les accents"));
});

test("par défaut : que des Reels, et pas de concours ni de promo", () => {
  const maintenant = new Date("2026-12-14T12:00:00Z");
  const m = (id: string, v: number, legende: string, reel = true) => ({ id, permalink: `https://instagram.com/reel/${id}`, caption: legende, media_type: reel ? "VIDEO" : "IMAGE", media_product_type: reel ? "REELS" : "FEED", media_url: `https://cdn/${id}`, view_count: v, like_count: v / 10, comments_count: 1, timestamp: "2026-12-10T10:00:00Z" });
  const r = choisirIdees([{ username: "a", media: [m("R1", 100, "Tuto rapide"), m("R2", 900, "CONCOURS : gagne ta tenue !"), m("R3", 500, "POV : lundi matin"), m("P1", 900, "photo", false), m("R4", 50, "x"), m("R5", 40, "-30% code promo")] }], { nb: 5, maintenant });
  assert.deepEqual(r.map((x) => x.url_post.split("/").pop()), ["R3", "R1"]);
  assert.ok(estNonReproductible("Jeu-concours : à gagner"));
  assert.ok(!estNonReproductible("3 erreurs à éviter au squat"));
  assert.ok(estNonReproductible("Just Dropped: SKIMS Intimates Advent Calendar"));
  assert.ok(estNonReproductible("🍾 ON PEUT ENFIN VOUS LE DIRE 🍾"));
  assert.ok(estNonReproductible("Notre nouvelle collection est là"));
  assert.ok(!estNonReproductible("POV : ton duo à l'Hyrox"));
});

test("tri Gemini : réponse vide, aucune idée non triée", () => {
  const c = (u: string) => ({ url_post: u, compte_source: "@a", format: "reel" as const, nb_jaime: 1, nb_vues: 1, titre: u, pourquoi_proposee: "p", score: 1 });
  assert.equal(appliquerTri([c("a"), c("b"), c("c")], null, 2).length, 0);
  assert.equal(nbVerdicts(null), 0);
  assert.equal(nbVerdicts({ idees: [{ url_post: "a" }] }), 1);
});

test("tri Gemini : une idée rejetée n'est jamais proposée, même mal répondue", () => {
  const c = (u: string, format: "reel" | "photo" = "reel") => ({ url_post: u, compte_source: "@waekura", format, nb_jaime: 1, nb_vues: 1, titre: "Présentation de notre nouveau bijou connecté", pourquoi_proposee: "p", score: 1 });
  const r = appliquerTri([c("annonce"), c("texte"), c("sans-titre"), c("titre-annonce"), c("photo", "photo"), c("bon")], { idees: [
    { url_post: "annonce", reproductible: true, titre: "Mon bijou connecté en gros plan", pourquoi: "C'est une simple annonce de nouveauté" },
    { url_post: "texte", reproductible: "false", titre: "x", pourquoi: "Promo" },
    { url_post: "sans-titre", reproductible: true, titre: "", pourquoi: "Humour" },
    { url_post: "titre-annonce", reproductible: true, titre: "Présentation de notre nouveau bijou connecté", pourquoi: "Curiosité" },
    { url_post: "photo", reproductible: "true", titre: "Ma bague portée au soleil, sur une main bronzée", pourquoi: "Belle lumière" },
    { url_post: "bon", reproductible: true, titre: "Mes mains enfilent une bague, en gros plan", pourquoi: "Geste satisfaisant" },
  ] }, 10);
  // Le Reel passe devant la photo, même si la photo était mieux classée
  assert.deepEqual(r.map((x) => x.url_post), ["bon", "photo"]);
});

test("un Reel sans fichier vidéo (musique sous licence) n'est pas proposé ; une photo, si", () => {
  const maintenant = new Date("2026-12-14T12:00:00Z");
  const m = (id: string, v: number, type: "reel" | "photo", fichier: boolean) => ({
    id, permalink: `https://instagram.com/p/${id}`, caption: "Tuto rapide", media_type: type === "reel" ? "VIDEO" : "IMAGE",
    media_product_type: type === "reel" ? "REELS" : "FEED", media_url: fichier ? `https://cdn/${id}` : undefined,
    view_count: v, like_count: v / 10, comments_count: 1, timestamp: "2026-12-10T10:00:00Z",
  });
  const comptes = [{ username: "a", media: [m("AVEC", 900, "reel", true), m("SANS", 950, "reel", false), m("PHOTO", 900, "photo", false), m("X", 10, "reel", true), m("Y", 10, "reel", true)] }];
  assert.deepEqual(choisirIdees(comptes, { nb: 5, maintenant }).map((x) => x.url_post.split("/").pop()), ["AVEC"]);
  assert.ok(!choisirIdees(comptes, { nb: 5, maintenant, reelsSeulement: false }).some((x) => x.url_post.endsWith("SANS")));
});

test("quelques photos chaque semaine : un quart au plus quand il y a assez de Reels, réparties au milieu", () => {
  const c = (u: string, format: "reel" | "photo" | "carrousel") => ({ url_post: u, compte_source: "@" + u, format, nb_jaime: 1, nb_vues: 1, titre: "t", pourquoi_proposee: "p", score: 1 });
  const reels = Array.from({ length: 20 }, (_, i) => c("R" + i, "reel")), photos = Array.from({ length: 6 }, (_, i) => c("P" + i, i % 2 ? "photo" : "carrousel"));
  const oui = (l: { url_post: string }[]) => ({ idees: l.map((x) => ({ url_post: x.url_post, reproductible: true, titre: "Ma bague au soleil", pourquoi: "Belle lumière" })) });
  const r = appliquerTri([...reels, ...photos], oui([...reels, ...photos]), 12).map((x) => x.url_post);
  assert.equal(r.length, 12);
  assert.equal(r.filter((u) => u.startsWith("P")).length, 3);
  assert.ok(r.findIndex((u) => u.startsWith("P")) < 6); // pas toutes à la fin
  // Peu de Reels : les photos complètent. Aucune photo : que des Reels.
  assert.equal(appliquerTri([...reels.slice(0, 2), ...photos], oui([...reels, ...photos]), 12).length, 8);
  assert.equal(appliquerTri(reels, oui(reels), 12).length, 12);
});

test("photosSeulement : ni Reel, ni concours", () => {
  const m = (id: string, type: string, j: number, caption = "Ma bague") => ({ permalink: `https://www.instagram.com/p/${id}/`, media_type: type, media_product_type: type === "VIDEO" ? "REELS" : "FEED", like_count: j, comments_count: 0, caption, media_url: "x" });
  const r = choisirIdees([{ username: "a", media: [m("V", "VIDEO", 900), m("P", "IMAGE", 900), m("C", "CAROUSEL_ALBUM", 800), m("J", "IMAGE", 950, "CONCOURS : gagne ta bague"), m("X", "IMAGE", 1), m("Y", "IMAGE", 1), m("Z", "IMAGE", 2)] }], { nb: 5, photosSeulement: true });
  assert.ok(r.length >= 2 && r.every((x) => x.format !== "reel" && !x.url_post.includes("/J/")));
});
