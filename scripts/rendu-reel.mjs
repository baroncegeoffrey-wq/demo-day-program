// Rend un Reel en MP4 sur ordinateur, avec le même montage que l'app.
// Usage : node scripts/rendu-reel.mjs <plan.json> <dossier public> <sortie.mp4>
//   plan.json : { "compte": "magwear", "plans": [ { "src": "rushs/r6.mp4", "debut_s": 4.3, "duree_s": 3, ... } ] }
//   les chemins « src » sont relatifs au dossier public
import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const [planJson, publicDir, sortie] = process.argv.slice(2);
const inputProps = JSON.parse(fs.readFileSync(planJson, "utf8"));
const racine = path.resolve(import.meta.dirname, "..");

const serveUrl = await bundle({
  entryPoint: path.join(racine, "scripts/reel-entree.tsx"),
  publicDir: path.resolve(publicDir),
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...(c.resolve?.alias ?? {}), "@": path.join(racine, "src") } } }),
});
const navigateur = process.env.CHROME ?? "/usr/bin/google-chrome";
const composition = await selectComposition({ serveUrl, id: process.env.COMPOSITION ?? "reel", inputProps, browserExecutable: navigateur });
console.log(`Reel : ${composition.durationInFrames} images (${(composition.durationInFrames / composition.fps).toFixed(1)} s)`);
let dernier = -1;
await renderMedia({
  composition, serveUrl, codec: "h264", audioCodec: "aac", crf: 20, jpegQuality: 96, colorSpace: "bt709", inputProps, outputLocation: sortie,
  browserExecutable: navigateur, concurrency: 1, chromiumOptions: { gl: "swangle" },
  frameRange: process.env.IMAGES ? process.env.IMAGES.split("-").map(Number) : null, // IMAGES=0-30 : un extrait, pour tester vite
  onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== dernier) { dernier = p; console.log(`${p * 10} %`); } },
});
console.log("Écrit : " + sortie);
