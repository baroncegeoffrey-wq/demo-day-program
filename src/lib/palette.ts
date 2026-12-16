// La palette d'une créatrice, lue dans ses derniers posts Instagram (carte « Ton univers visuel » du Profil).
//
// Exemple avec Léa : ses photos de bougies donnent Crème, Lin, Caramel et Prune.
// Méthode simple : chaque image est réduite à 48 × 48 pixels, on range les pixels par teinte proche,
// on garde les 4 teintes les plus présentes (assez différentes entre elles), et on leur donne
// le nom de la couleur la plus proche dans une petite liste.

export interface Couleur { hex: string; nom: string }

const NOMS: [string, number, number, number][] = [
  ["Blanc", 250, 250, 248], ["Crème", 255, 248, 236], ["Lin", 237, 227, 211], ["Beige", 217, 195, 165],
  ["Sable", 200, 176, 138], ["Caramel", 176, 122, 69], ["Marron", 107, 66, 38], ["Gris clair", 207, 207, 207],
  ["Gris", 140, 140, 140], ["Anthracite", 58, 58, 58], ["Noir", 17, 17, 17], ["Prune", 43, 27, 61],
  ["Violet", 123, 79, 160], ["Lilas", 190, 165, 215], ["Rose poudré", 233, 196, 200], ["Rose", 230, 138, 174],
  ["Fuchsia", 214, 51, 132], ["Rouge", 192, 57, 43], ["Corail", 240, 124, 90], ["Orange", 230, 126, 34],
  ["Moutarde", 212, 160, 23], ["Jaune", 242, 208, 75], ["Vert sauge", 156, 175, 136], ["Kaki", 110, 112, 60],
  ["Vert", 62, 142, 90], ["Lagon", 15, 125, 116], ["Bleu ciel", 142, 197, 232], ["Bleu", 47, 109, 181], ["Marine", 31, 46, 77],
];

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const nommer = (c: number[]) => NOMS.reduce((m, n) => (dist(c, n.slice(1) as number[]) < dist(c, m.slice(1) as number[]) ? n : m))[0];

function charger(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => ok(im);
    im.onerror = ko;
    im.src = url;
  });
}

export async function paletteDe(urls: string[], n = 4): Promise<Couleur[]> {
  const cases = new Map<string, { somme: number[]; nb: number }>();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  for (const url of urls) {
    try {
      const im = await charger(url);
      ctx.drawImage(im, 0, 0, 48, 48);
      const d = ctx.getImageData(0, 0, 48, 48).data;
      for (let i = 0; i < d.length; i += 4) {
        const cle = `${d[i] >> 5}-${d[i + 1] >> 5}-${d[i + 2] >> 5}`;
        const c = cases.get(cle) ?? { somme: [0, 0, 0], nb: 0 };
        c.somme[0] += d[i]; c.somme[1] += d[i + 1]; c.somme[2] += d[i + 2]; c.nb++;
        cases.set(cle, c);
      }
    } catch { /* image illisible : on passe à la suivante */ }
  }
  const tri = [...cases.values()].sort((a, b) => b.nb - a.nb).map((c) => c.somme.map((v) => v / c.nb));
  const gardees: number[][] = [];
  for (const c of tri) {
    if (gardees.every((g) => dist(g, c) > 60)) gardees.push(c);
    if (gardees.length >= n) break;
  }
  return gardees.map((c) => ({ hex: hex(c), nom: nommer(c) }));
}
