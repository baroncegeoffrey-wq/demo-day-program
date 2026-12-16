// Recolle les morceaux d'un Reel rendus sur plusieurs machines (voir src/app/api/montage/route.ts).
// Les images ne sont pas recompressées : on copie les paquets vidéo les uns derrière les autres, donc aucune perte.
//
// Exemple avec Léa : son Reel de 30 s est rendu par 5 machines (6 s chacune), plus une pour le son.

import { BufferSource, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource, ALL_FORMATS, Input, Mp4OutputFormat, Output } from "mediabunny";

export interface Morceau { debut: number; fin: number } // première et dernière image, incluses

// Partage le Reel en morceaux de taille égale : environ 170 images par machine, 5 machines au plus
export function partager(images: number, parMachine = 170, max = 5): Morceau[] {
  const n = Math.min(max, Math.max(1, Math.ceil(images / parMachine)));
  return Array.from({ length: n }, (_, i) => ({ debut: Math.floor((i * images) / n), fin: Math.floor(((i + 1) * images) / n) - 1 }));
}

const ouvrir = (b: Uint8Array) => new Input({ source: new BufferSource(b), formats: ALL_FORMATS });

export async function assembler(videos: { fichier: Uint8Array; debut: number }[], audio: Uint8Array | null, ips: number, images: number): Promise<Buffer> {
  const cible = new BufferTarget();
  const sortie = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: cible });
  const pistes = await Promise.all(videos.map(async (v) => {
    const piste = await ouvrir(v.fichier).getPrimaryVideoTrack();
    if (!piste?.codec) throw new Error("Un morceau du Reel est illisible.");
    return { piste, debut: v.debut };
  }));
  const video = new EncodedVideoPacketSource(pistes[0].piste.codec!);
  sortie.addVideoTrack(video, { frameRate: ips });
  const pisteSon = audio ? await ouvrir(audio).getPrimaryAudioTrack() : null;
  const son = pisteSon?.codec ? new EncodedAudioPacketSource(pisteSon.codec) : null;
  if (son) sortie.addAudioTrack(son);
  await sortie.start();

  for (const { piste, debut } of pistes) {
    const depart = debut / ips - (await piste.getFirstTimestamp());
    const decoderConfig = (await piste.getDecoderConfig()) ?? undefined;
    for await (const p of new EncodedPacketSink(piste).packets()) {
      await video.add(p.clone({ timestamp: p.timestamp + depart }), { decoderConfig });
    }
  }
  if (son && pisteSon) {
    const decoderConfig = (await pisteSon.getDecoderConfig()) ?? undefined;
    const fin = images / ips;
    for await (const p of new EncodedPacketSink(pisteSon).packets()) {
      if (p.timestamp >= fin) break;
      await son.add(p, { decoderConfig });
    }
  }
  await sortie.finalize();
  if (!cible.buffer) throw new Error("Le Reel n'a pas pu être recollé.");
  return Buffer.from(cible.buffer);
}
