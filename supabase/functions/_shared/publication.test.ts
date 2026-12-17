// Tests de la publication : node --experimental-strip-types supabase/functions/_shared/publication.test.ts
import assert from "node:assert/strict";
import { choisirEnvoi, configurationAudio, dateAVenir, messagePublication, nettoyerLegende, prochaineDateAVenir, versSon } from "./publication.ts";

let ok = 0;
const test = (nom: string, f: () => void) => { f(); ok++; console.log("ok  " + nom); };
const dossier = "lea/post1";

test("le Reel monté passe avant tout", () => {
  assert.deepEqual(choisirEnvoi(dossier, true, [{ fichier: "a.mp4", type: "video", ordre: 1 }]), { genre: "reel", fichier: "lea/post1/reel.mp4" });
});

test("des clips sans Reel monté : on ne publie pas", () => {
  assert.equal(choisirEnvoi(dossier, false, [{ fichier: "a.mp4", type: "video", ordre: 1 }]).genre, "rien");
});

test("une photo, puis un carrousel trié par ordre", () => {
  assert.deepEqual(choisirEnvoi(dossier, false, [{ fichier: "a.jpg", type: "photo", ordre: 1 }]), { genre: "photo", fichier: "a.jpg" });
  const c = choisirEnvoi(dossier, false, [{ fichier: "b.jpg", type: "photo", ordre: 2 }, { fichier: "a.jpg", type: "photo", ordre: 1 }]);
  assert.deepEqual(c, { genre: "carrousel", fichiers: [{ fichier: "a.jpg", type: "photo" }, { fichier: "b.jpg", type: "photo" }] });
});

test("légende : 30 hashtags au plus", () => {
  const tags = Array.from({ length: 35 }, (_, i) => `#t${i}`).join(" ");
  assert.equal((nettoyerLegende("Coucou " + tags).match(/#/g) ?? []).length, 30);
});

test("erreurs Meta en clair", () => {
  assert.equal(messagePublication('{"error":{"code":190,"message":"x"}}'), "le jeton Meta a expiré ou n'est pas valide");
  assert.ok(messagePublication('{"error":{"code":10,"message":"Application does not have permission"}}').includes("instagram_content_publish"));
});

test("musique : format Instagram et post.audio", () => {
  assert.equal(configurationAudio(null), null);
  assert.equal(configurationAudio({ id: "abc" }), null);
  assert.deepEqual(JSON.parse(configurationAudio({ id: "587784541076604", volume_video: 0 })!), { audio_id: "587784541076604", audio_volume: 80, video_volume: 0 });
  const s = versSon({ audio_id: "1", title: "Birthday Wish", display_artist: "Shuba", duration_in_ms: 153760, audio_type: "music", download_url: "https://x" });
  assert.deepEqual([s.titre, s.artiste, s.duree_s, s.type], ["Birthday Wish", "Shuba", 154, "music"]);
  assert.equal(versSon({ audio_id: "2", ig_username: "gymshark", audio_type: "original_sound" }).artiste, "@gymshark");
});

// Dates en heure locale : le test marche quel que soit le fuseau de la machine
const jeudi10h = new Date(2026, 11, 17, 10, 0);
test("une date passée n'est pas à venir, ni une date dans 5 minutes", () => {
  assert.equal(dateAVenir(new Date(2026, 11, 16, 18, 0), jeudi10h), false);
  assert.equal(dateAVenir(new Date(2026, 11, 17, 10, 5), jeudi10h), false);
  assert.equal(dateAVenir(new Date(2026, 11, 17, 18, 0), jeudi10h), true);
  assert.equal(dateAVenir(new Date("pas une date"), jeudi10h), false);
});

test("brouillon ancien : la prochaine date à venir, à la même heure", () => {
  assert.deepEqual(prochaineDateAVenir(new Date(2026, 11, 16, 18, 0), jeudi10h), new Date(2026, 11, 17, 18, 0));
  assert.deepEqual(prochaineDateAVenir(new Date(2026, 11, 16, 18, 0), new Date(2026, 11, 17, 19, 0)), new Date(2026, 11, 18, 18, 0));
  assert.deepEqual(prochaineDateAVenir(new Date(2026, 11, 1, 10, 5), jeudi10h), new Date(2026, 11, 18, 10, 5));
});

test("une date déjà à venir ne bouge pas", () => {
  const samedi = new Date(2026, 11, 19, 9, 30);
  assert.equal(prochaineDateAVenir(samedi, jeudi10h), samedi);
});

console.log(`\n${ok} tests de publication OK`);
