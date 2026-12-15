// Prépare le montage pour le serveur (Vercel Sandbox) : un « bundle » Remotion du Reel, rangé dans .remotion/.
// Lancé avant « next build ». C'est exactement le même montage que dans l'app (ReelComposition).
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";

const racine = path.resolve(import.meta.dirname, "..");
const sortie = path.join(racine, ".remotion");
await bundle({
  entryPoint: path.join(racine, "scripts/reel-entree.tsx"),
  publicDir: path.join(racine, "public"),
  outDir: sortie,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...(c.resolve?.alias ?? {}), "@": path.join(racine, "src") } } }),
});
// Sans les cartes de débogage (.map) : 4 fois plus léger à copier dans le serveur
// (et on retire les liens vers ces cartes, sinon le rendu les cherche)
for (const f of fs.readdirSync(sortie)) {
  const fichier = path.join(sortie, f);
  if (f.endsWith(".map")) fs.rmSync(fichier);
  else if (f.endsWith(".js")) fs.writeFileSync(fichier, fs.readFileSync(fichier, "utf8").replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, "\n"));
}
console.log("Montage prêt pour le serveur : " + sortie);
