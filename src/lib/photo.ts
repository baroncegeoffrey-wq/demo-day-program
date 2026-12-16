// Prépare une photo du téléphone pour Instagram, avant de l'envoyer.
//
// Exemple avec Léa : elle photographie sa bague avec son iPhone. La photo fait 4032 × 3024, en HEIC, au format 3:4.
// Instagram veut du JPEG, et au plus haut du 4:5. Ici : on la remet droite, on la recadre en 4:5 au centre, on la réduit
// à 1440 × 1800, on corrige la lumière (comme pour les Reels), et on l'enregistre en JPEG.

import { courbesImage, mesurerLumiere } from "../../supabase/functions/_shared/montage";

export const FORMAT_PHOTO = 4 / 5;
const LARGEUR = 1440;

async function ouvrir(fichier: File): Promise<{ image: CanvasImageSource; l: number; h: number; fermer: () => void }> {
  const url = URL.createObjectURL(fichier);
  const img = new Image();
  img.src = url;
  try { await img.decode(); }
  catch {
    URL.revokeObjectURL(url);
    throw new Error("Ce téléphone n'arrive pas à lire cette photo. Essaie avec une autre, ou fais une capture d'écran de la photo.");
  }
  return { image: img, l: img.naturalWidth, h: img.naturalHeight, fermer: () => URL.revokeObjectURL(url) };
}

// decalage : de -1 (garder la gauche ou le haut) à 1 (garder la droite ou le bas), 0 = le centre
export async function preparerPhoto(fichier: File, { lumiere = true, decalage = 0 } = {}): Promise<File> {
  const { image, l, h, fermer } = await ouvrir(fichier);
  try {
    const tropLarge = l / h > FORMAT_PHOTO;
    const cl = tropLarge ? h * FORMAT_PHOTO : l, ch = tropLarge ? h : l / FORMAT_PHOTO;
    // On n'agrandit jamais une petite photo : elle deviendrait floue
    const largeur = Math.round(Math.min(LARGEUR, cl));
    const toile = document.createElement("canvas");
    toile.width = largeur; toile.height = Math.round(largeur / FORMAT_PHOTO);
    const ctx = toile.getContext("2d", { willReadFrequently: lumiere });
    if (!ctx) throw new Error("Impossible de préparer la photo sur ce téléphone.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, ((l - cl) / 2) * (1 + decalage), ((h - ch) / 2) * (1 + decalage), cl, ch, 0, 0, toile.width, toile.height);
    if (lumiere) eclairer(ctx, toile.width, toile.height);
    const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, "image/jpeg", 0.92));
    if (!blob) throw new Error("Impossible d'enregistrer la photo.");
    return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } finally { fermer(); }
}

// La même mesure que pour les clips d'un Reel. Une photo se regarde seule : si elle est sombre, on l'éclaircit
// plus franchement qu'un clip, et on n'ajoute du contraste que si elle est déjà bien exposée.
function eclairer(ctx: CanvasRenderingContext2D, l: number, h: number) {
  const petit = document.createElement("canvas");
  petit.width = 64; petit.height = 80;
  const p = petit.getContext("2d");
  if (!p) return;
  p.drawImage(ctx.canvas, 0, 0, 64, 80);
  const correction = mesurerLumiere(p.getImageData(0, 0, 64, 80).data);
  const sansClairs = correction.blanc <= 0.8; // rien de lumineux dans l'image : photo prise dans la pénombre
  const sombre = sansClairs || correction.gamma < 0.9;
  if (sansClairs) correction.blanc = 0.65;
  if (correction.gamma < 0.9) correction.gamma = correction.gamma ** 1.4;
  const courbes = courbesImage(correction, { contraste: sombre ? 0 : 0.12, ombres: [0, 0, 0], clairs: [0, 0, 0] });
  const tables = courbes.map((c) => Uint8ClampedArray.from({ length: 256 }, (_, v) => {
    const x = (v / 255) * 32, i = Math.min(31, Math.floor(x));
    return (c[i] + (c[i + 1] - c[i]) * (x - i)) * 255;
  }));
  const image = ctx.getImageData(0, 0, l, h), d = image.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = tables[0][d[i]]; d[i + 1] = tables[1][d[i + 1]]; d[i + 2] = tables[2][d[i + 2]]; }
  ctx.putImageData(image, 0, 0);
}
