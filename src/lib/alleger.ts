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

  // Trois façons de faire, de la plus rapide à la plus lente : chaque téléphone accepte au moins une d'elles en général.
  //   1. mediabunny tout seul (H.264 « High ») ; 2. H.264 simple (« Baseline »), seul accepté par certains Android ;
  //   3. on relit la vidéo et on la réenregistre en direct (une vidéo de 8 s prend 8 s).
  const raisons: string[] = [];
  for (const methode of [convertir, convertirSimple, reenregistrer]) {
    try {
      surProgres?.(0);
      const legere = await methode(fichier, surProgres);
      if (legere.size > 0 && legere.size <= LIMITE_ENVOI) return legere;
      raisons.push(`${mo(legere.size)} Mo après`);
    } catch (e) {
      raisons.push(e instanceof Error ? e.message : String(e));
    }
  }
  console.warn("Vidéo non allégée :", raisons);
  if (accepte && fichier.size <= LIMITE_ENVOI) return prete;
  const detail = ` [${raisons.map((r, i) => `${i + 1}: ${r.slice(0, 60)}`).join(" ; ")}]`;
  throw new Error((accepte
    ? `Ta vidéo est trop lourde (${mo(fichier.size)} Mo, 50 Mo au plus). Filme plus court, ou choisis 1080p (Full HD) dans les réglages de ton appareil photo.`
    : "Ton téléphone a filmé dans un format qu'on ne sait pas lire. Choisis MP4 dans les réglages de ton appareil photo, puis refilme.") + detail);
}

const nomMp4 = (f: File) => f.name.replace(/\.[^.]*$/, "") + ".mp4";
const debitPour = (duree: number) => {
  const d = Math.round(Math.min(DEBIT_MAX, (CIBLE * 8) / duree - 160_000)); // 160 kb/s gardés pour le son
  if (d < 1_000_000) throw new Error(`vidéo trop longue (${Math.round(duree)} s)`);
  return d;
};
// Les tailles réduites, paires (le H.264 le veut). Ex. 2160 × 3840 → 1080 × 1920
function reduire(l: number, h: number, grandCote = GRAND_COTE) {
  const r = Math.min(1, grandCote / Math.max(l, h));
  return { width: Math.round((l * r) / 2) * 2, height: Math.round((h * r) / 2) * 2 };
}

// Si rien n'avance pendant 30 s, on passe à la méthode suivante : la créatrice ne doit jamais rester bloquée
function surveiller<T>(travail: (avance: () => void) => Promise<T>, arreter: () => void): Promise<T> {
  let dernier = Date.now();
  let garde: ReturnType<typeof setInterval>;
  const blocage = new Promise<never>((_, non) => {
    garde = setInterval(() => { if (Date.now() - dernier > SANS_AVANCER_MS) { arreter(); non(new Error("n'avance plus")); } }, 2_000);
  });
  return Promise.race([travail(() => { dernier = Date.now(); }), blocage]).finally(() => clearInterval(garde));
}

// 1. mediabunny fait tout
async function convertir(fichier: File, surProgres?: (p: number) => void): Promise<File> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import("mediabunny");
  const entree = new Input({ source: new BlobSource(fichier), formats: ALL_FORMATS });
  try {
    const debit = debitPour(Math.max(1, await entree.computeDuration()));
    const cible = new BufferTarget();
    const conversion = await Conversion.init({
      input: entree,
      output: new Output({ format: new Mp4OutputFormat(), target: cible }),
      tracks: "primary",
      video: async (piste) => ({
        codec: "avc", ...reduire(await piste.getDisplayWidth(), await piste.getDisplayHeight()), fit: "fill", bitrate: debit, forceTranscode: true,
      }),
      audio: { codec: "aac" },
    });
    const ecartee = conversion.discardedTracks.find((d) => d.track.type === "video");
    if (ecartee || !conversion.isValid) throw new Error(ecartee?.reason ?? "conversion impossible");
    await surveiller(async (avance) => {
      conversion.onProgress = (p) => { avance(); surProgres?.(p); };
      await conversion.execute();
    }, () => { void conversion.cancel().catch(() => {}); });
    if (!cible.buffer) throw new Error("conversion vide");
    return new File([cible.buffer], nomMp4(fichier), { type: "video/mp4" });
  } finally {
    entree.dispose();
  }
}

// 2. Image par image, avec un H.264 plus simple
async function convertirSimple(fichier: File, surProgres?: (p: number) => void): Promise<File> {
  const m = await import("mediabunny");
  if (typeof VideoEncoder === "undefined") throw new Error("pas d'encodeur");
  const entree = new m.Input({ source: new m.BlobSource(fichier), formats: m.ALL_FORMATS });
  let fini = false;
  try {
    const duree = Math.max(1, await entree.computeDuration()), debit = debitPour(duree);
    const piste = await entree.getPrimaryVideoTrack();
    if (!piste || !(await piste.canDecode())) throw new Error("vidéo illisible ici");
    const l = await piste.getDisplayWidth(), h = await piste.getDisplayHeight();

    let choix: { codec: string; width: number; height: number } | null = null;
    for (const cote of [GRAND_COTE, 1280]) {
      const taille = reduire(l, h, cote);
      for (const codec of ["avc1.4d0028", "avc1.42e028", "avc1.420028", "avc1.42e01f", "avc1.42001f"]) {
        const r = await VideoEncoder.isConfigSupported({ codec, ...taille, bitrate: debit, framerate: 30 }).catch(() => null);
        if (r?.supported) { choix = { codec, ...taille }; break; }
      }
      if (choix) break;
    }
    if (!choix) throw new Error("aucun H.264");

    const cible = new m.BufferTarget();
    const sortie = new m.Output({ format: new m.Mp4OutputFormat(), target: cible });
    const video = new m.VideoSampleSource({ codec: "avc", fullCodecString: choix.codec, bitrate: debit });
    sortie.addVideoTrack(video);

    // Le son : recopié tel quel (les téléphones filment en AAC)
    const son = await entree.getPrimaryAudioTrack();
    const codecSon = son ? await son.getCodec() : null;
    const pisteSon = son && codecSon === "aac" ? new m.EncodedAudioPacketSource("aac") : null;
    if (pisteSon) sortie.addAudioTrack(pisteSon);

    await surveiller(async (avance) => {
      await sortie.start();
      const depart = await entree.getFirstTimestamp();
      const images = async () => {
        const puits = new m.CanvasSink(piste, { width: choix.width, height: choix.height, fit: "fill", poolSize: 2 });
        for await (const { canvas, timestamp, duration } of puits.canvases()) {
          if (fini) return;
          const image = new m.VideoSample(canvas, { timestamp: Math.max(0, timestamp - depart), duration });
          await video.add(image);
          image.close();
          avance(); surProgres?.(Math.min(1, timestamp / duree));
        }
        video.close();
      };
      const paquets = async () => {
        if (!son || !pisteSon) return;
        const meta = { decoderConfig: (await son.getDecoderConfig()) ?? undefined };
        for await (const p of new m.EncodedPacketSink(son).packets()) {
          if (fini) return;
          await pisteSon.add(p.clone({ timestamp: Math.max(0, p.timestamp - depart) }), meta);
        }
        pisteSon.close();
      };
      await Promise.all([images(), paquets()]);
      await sortie.finalize();
    }, () => { fini = true; void sortie.cancel().catch(() => {}); });
    if (!cible.buffer) throw new Error("conversion vide");
    return new File([cible.buffer], nomMp4(fichier), { type: "video/mp4" });
  } finally {
    fini = true;
    entree.dispose();
  }
}

// 3. Le téléphone lit sa vidéo, on la réenregistre en plus petit, en direct
async function reenregistrer(fichier: File, surProgres?: (p: number) => void): Promise<File> {
  if (typeof MediaRecorder === "undefined") throw new Error("pas d'enregistreur");
  const type = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    .find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error("aucun format");
  const url = URL.createObjectURL(fichier);
  const el = document.createElement("video") as HTMLVideoElement & { captureStream?: () => MediaStream };
  el.muted = true; el.playsInline = true; el.preload = "auto"; el.src = url;
  // Dans la page mais invisible : hors de la page, certains téléphones ne lisent pas la vidéo
  Object.assign(el.style, { position: "fixed", left: "0", bottom: "0", width: "2px", height: "2px", opacity: "0.01", pointerEvents: "none" });
  document.body.appendChild(el);
  let image = 0, enregistreur: MediaRecorder | null = null;
  try {
    return await surveiller(async (avance) => {
      await new Promise<void>((oui, non) => { el.onloadeddata = () => oui(); el.onerror = () => non(new Error("lecture impossible")); });
      const toile = document.createElement("canvas");
      Object.assign(toile, reduire(el.videoWidth, el.videoHeight));
      const dessin = toile.getContext("2d")!;
      const flux = toile.captureStream(30);
      el.captureStream?.().getAudioTracks().forEach((t) => flux.addTrack(t));
      const morceaux: Blob[] = [];
      enregistreur = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: debitPour(Math.max(1, el.duration || 1)) });
      enregistreur.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
      const arret = new Promise<void>((oui, non) => { enregistreur!.onstop = () => oui(); enregistreur!.onerror = () => non(new Error("enregistrement coupé")); });
      const dessiner = () => {
        dessin.drawImage(el, 0, 0, toile.width, toile.height);
        if (!el.paused) { avance(); surProgres?.(Math.min(1, el.currentTime / (el.duration || 1))); }
        image = requestAnimationFrame(dessiner);
      };
      const fin = new Promise<void>((oui) => { el.onended = () => oui(); });
      dessiner();
      enregistreur.start(1000);
      await el.play();
      await fin;
      enregistreur.stop();
      await arret;
      const brut = new File(morceaux, nomMp4(fichier), { type: type.split(";")[0] });
      return type.startsWith("video/mp4") ? brut : await enMp4(brut);
    }, () => { el.pause(); });
  } finally {
    cancelAnimationFrame(image);
    const r = enregistreur as MediaRecorder | null;
    if (r && r.state !== "inactive") r.stop();
    el.remove(); URL.revokeObjectURL(url);
  }
}

// Change juste l'emballage (webm → mp4), sans réencoder : le stockage n'accepte que mp4 et mov
async function enMp4(fichier: File): Promise<File> {
  const m = await import("mediabunny");
  const entree = new m.Input({ source: new m.BlobSource(fichier), formats: m.ALL_FORMATS });
  try {
    const cible = new m.BufferTarget();
    const c = await m.Conversion.init({ input: entree, output: new m.Output({ format: new m.Mp4OutputFormat(), target: cible }) });
    if (!c.isValid) throw new Error("emballage impossible");
    await c.execute();
    if (!cible.buffer) throw new Error("emballage vide");
    return new File([cible.buffer], nomMp4(fichier), { type: "video/mp4" });
  } finally { entree.dispose(); }
}
