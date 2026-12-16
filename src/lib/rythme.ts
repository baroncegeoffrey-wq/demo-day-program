// Écoute la musique choisie dans le téléphone et trouve son tempo, pour caler les coupes du Reel dessus.
//
// Exemple avec Léa : elle choisit un son tendance. On décode les 30 premières secondes, on repère les
// « attaques » (les moments où le son cogne : grosse caisse, claquement) et on en déduit le tempo.
// Le montage met ensuite chaque coupe sur un temps (voir calerSurTemps).

import { enveloppes, estimerTempo, silences, trouverDecalage, type Rythme } from "../../supabase/functions/_shared/montage";

const cache = new Map<string, Promise<Rythme | null>>();

export function analyserRythme(url: string): Promise<Rythme | null> {
  if (!cache.has(url)) cache.set(url, analyser(url).catch(() => null));
  return cache.get(url)!;
}

async function analyser(url: string): Promise<Rythme | null> {
  const donnees = await (await fetch(url)).arrayBuffer();
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const son = await new Promise<AudioBuffer>((ok, ko) => ctx.decodeAudioData(donnees, ok, ko));
    const taux = son.sampleRate;
    const n = Math.min(son.length, Math.round(taux * 30));
    // Un seul canal, avec un filtre passe-bas simple : on écoute surtout la grosse caisse
    const canaux = Array.from({ length: son.numberOfChannels }, (_, c) => son.getChannelData(c));
    const fenetre = Math.round(taux * 0.01); // une valeur toutes les 10 ms
    const energies: number[] = [];
    let filtre = 0;
    const a = Math.exp(-2 * Math.PI * 180 / taux);
    for (let debut = 0; debut + fenetre <= n; debut += fenetre) {
      let e = 0;
      for (let i = debut; i < debut + fenetre; i++) {
        let x = 0;
        for (const c of canaux) x += c[i];
        filtre = a * filtre + (1 - a) * (x / canaux.length);
        e += filtre * filtre;
      }
      energies.push(Math.sqrt(e / fenetre));
    }
    // Les attaques : seulement les hausses d'énergie
    const attaques = energies.map((e, i) => (i ? Math.max(0, e - energies[i - 1]) : 0));
    return estimerTempo(attaques, 0.01);
  } finally {
    ctx.close().catch(() => {});
  }
}

// La vidéo d'origine a-t-elle vraiment du son ? Instagram retire parfois la musique sous licence
// quand il donne la vidéo à une appli : on ne propose « le son de l'original » que s'il est audible.
const sons = new Map<string, Promise<boolean>>();
export function aDuSon(url: string): Promise<boolean> {
  if (!sons.has(url)) sons.set(url, (async () => {
    const donnees = await (await fetch(url)).arrayBuffer();
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    try {
      const son = await new Promise<AudioBuffer>((ok, ko) => ctx.decodeAudioData(donnees, ok, ko));
      const d = son.getChannelData(0);
      let e = 0, n = 0;
      for (let i = 0; i < d.length; i += 20) { e += d[i] * d[i]; n++; }
      return n > 0 && Math.sqrt(e / n) > 0.004;
    } finally {
      ctx.close().catch(() => {});
    }
  })().catch(() => false));
  return sons.get(url)!;
}

// La durée réelle d'un clip, en secondes (null si le téléphone n'arrive pas à la lire)
export function dureeClip(url: string): Promise<number | null> {
  return new Promise((ok) => {
    const v = document.createElement("video");
    const finir = (d: number | null) => { clearTimeout(limite); v.removeAttribute("src"); v.load(); ok(d); };
    const limite = setTimeout(() => finir(null), 8000);
    v.preload = "metadata"; v.muted = true;
    v.addEventListener("loadedmetadata", () => finir(Number.isFinite(v.duration) ? v.duration : null), { once: true });
    v.addEventListener("error", () => finir(null), { once: true });
    v.src = url;
  });
}

// Le son d'une vidéo, en trois bandes d'énergie (voir enveloppes). 60 s au plus : un Reel n'en fait pas davantage.
const bandes = new Map<string, Promise<number[][] | null>>();
function lireBandes(url: string): Promise<number[][] | null> {
  if (!bandes.has(url)) bandes.set(url, (async () => {
    const donnees = await (await fetch(url)).arrayBuffer();
    // 16 000 mesures par seconde suffisent, et le calcul reste rapide sur un téléphone
    const ctx = new OfflineAudioContext(1, 16000, 16000);
    const son = await new Promise<AudioBuffer>((ok, ko) => ctx.decodeAudioData(donnees, ok, ko));
    return enveloppes(son.getChannelData(0).subarray(0, 60 * son.sampleRate), son.sampleRate);
  })().catch(() => null));
  return bandes.get(url)!;
}

// Les moments où la musique de l'original s'arrête
export async function arretsMusique(url: string) {
  const b = await lireBandes(url);
  return b ? silences(b) : [];
}

// Quand la musique de l'original démarre dans la prise de Léa (null : on ne l'entend pas)
export async function calerSurOriginal(clip: string, original: string): Promise<number | null> {
  const [c, o] = await Promise.all([lireBandes(clip), lireBandes(original)]);
  return c && o ? trouverDecalage(c, o) : null;
}
