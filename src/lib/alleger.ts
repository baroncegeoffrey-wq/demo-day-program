// Allège une vidéo dans le téléphone avant de l'envoyer.
//
// Pourquoi : Supabase (offre gratuite) refuse les fichiers de plus de 50 Mo, et un téléphone qui filme en 4K
// les dépasse en une dizaine de secondes. Exemple : Léa filme 12 s en 4K (75 Mo), l'app en fait une vidéo
// 1080p d'environ 12 Mo, sans perte visible : le Reel final est en 1080 × 1920 de toute façon.
//
// Une vidéo déjà légère part telle quelle. Si le téléphone ne sait pas alléger, on dit clairement quoi faire.

export const LIMITE_ENVOI = 50 * 1024 * 1024; // la limite de Supabase
const SEUIL = 40 * 1024 * 1024;               // au-delà, on allège
const CIBLE = 36 * 1024 * 1024;               // taille visée au plus
const GRAND_COTE = 1920;
const DEBIT_MAX = 8_000_000;
const TYPES_ACCEPTES = ["video/mp4", "video/quicktime"]; // ceux du bucket « medias »
const SANS_AVANCER_MS = 30_000;

const EXTENSIONS: Record<string, string> = {
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp", mkv: "video/x-matroska",
};

// Certains téléphones ne disent pas le type du fichier : on le déduit alors de son nom
export function typeDe(fichier: File): string {
  const type = fichier.type.split(";")[0].toLowerCase();
  return type || EXTENSIONS[(fichier.name.split(".").pop() ?? "").toLowerCase()] || "";
}

const mo = (octets: number) => Math.round(octets / 1024 / 1024);

export async function allegerVideo(fichier: File, surProgres?: (p: number) => void): Promise<File> {
  const type = typeDe(fichier);
  if (!type.startsWith("video/")) return fichier;
  const accepte = TYPES_ACCEPTES.includes(type);
  const prete = fichier.type === type ? fichier : new File([fichier], fichier.name, { type });
  if (accepte && fichier.size <= SEUIL) return prete;

  try {
    surProgres?.(0);
    const legere = await convertir(fichier, surProgres);
    if (legere.size <= LIMITE_ENVOI) return legere;
  } catch (e) {
    console.warn("Vidéo non allégée :", e);
  }
  if (accepte && fichier.size <= LIMITE_ENVOI) return prete;
  throw new Error(accepte
    ? `Ta vidéo est trop lourde (${mo(fichier.size)} Mo, 50 Mo au plus). Filme plus court, ou choisis 1080p (Full HD) dans les réglages de ton appareil photo.`
    : "Ton téléphone a filmé dans un format qu'on ne sait pas lire. Choisis MP4 dans les réglages de ton appareil photo, puis refilme.");
}

async function convertir(fichier: File, surProgres?: (p: number) => void): Promise<File> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import("mediabunny");
  const entree = new Input({ source: new BlobSource(fichier), formats: ALL_FORMATS });
  try {
    const duree = Math.max(1, await entree.computeDuration());
    const debit = Math.round(Math.min(DEBIT_MAX, (CIBLE * 8) / duree - 160_000)); // 160 kb/s gardés pour le son
    if (debit < 1_000_000) throw new Error(`vidéo trop longue (${Math.round(duree)} s)`);
    const cible = new BufferTarget();
    const conversion = await Conversion.init({
      input: entree,
      output: new Output({ format: new Mp4OutputFormat(), target: cible }),
      tracks: "primary",
      video: async (piste) => {
        const l = await piste.getDisplayWidth(), h = await piste.getDisplayHeight();
        const r = Math.min(1, GRAND_COTE / Math.max(l, h));
        const pair = (x: number) => Math.round((x * r) / 2) * 2; // le H.264 veut des tailles paires
        return { codec: "avc", width: pair(l), height: pair(h), fit: "fill", bitrate: debit, forceTranscode: true };
      },
      audio: { codec: "aac" },
    });
    if (!conversion.isValid || !conversion.utilizedTracks.some((p) => p.type === "video")) throw new Error("ce téléphone ne sait pas convertir cette vidéo");

    // Si rien n'avance pendant 30 s, on arrête : la créatrice ne doit jamais rester bloquée
    let dernier = Date.now(), bloque = false;
    conversion.onProgress = (p) => { dernier = Date.now(); surProgres?.(p); };
    const garde = setInterval(() => {
      if (Date.now() - dernier > SANS_AVANCER_MS) { bloque = true; void conversion.cancel(); }
    }, 2_000);
    try { await conversion.execute(); }
    catch (e) { throw bloque ? new Error("la conversion n'avance plus") : e; }
    finally { clearInterval(garde); }
    if (!cible.buffer) throw new Error("conversion vide");
    return new File([cible.buffer], fichier.name.replace(/\.[^.]*$/, "") + ".mp4", { type: "video/mp4" });
  } finally {
    entree.dispose();
  }
}
