// Montage du Reel sur un serveur (Vercel Sandbox) : fluide quel que soit le téléphone.
//
// Exemple avec Léa : ses 5 plans sont filmés, elle a choisi le son de la vidéo d'origine. Son téléphone
// appelle cette route avec le plan de montage. Le serveur :
//   1. vérifie qui elle est (son jeton Supabase) et que le post est bien à elle,
//   2. démarre une machine Linux qui a déjà Chrome et Remotion (une sauvegarde prête, ou on la crée la 1re fois),
//   3. y copie le montage (.remotion, préparé au build) et rend le MP4 avec ses vrais clips,
//   4. range reel.mp4 dans ses fichiers Supabase (avec SES droits, pas de clé secrète).
// Le téléphone reçoit l'avancement en direct. S'il ferme l'app, le rendu continue et le Reel est rangé quand même.

import fs from "node:fs/promises";
import path from "node:path";
import { createSandbox, renderMediaOnVercel } from "@remotion/vercel";
import { Sandbox, Snapshot } from "@vercel/sandbox";
import { get, put } from "@vercel/blob";
import { waitUntil } from "@vercel/functions";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 300;

const RESSOURCES = { vcpus: 4 };
const DUREE_MACHINE = 6 * 60 * 1000;

type Message =
  | { type: "etape"; texte: string; progres: number }
  | { type: "fini"; taille: number }
  | { type: "erreur"; message: string };

// Copie le montage préparé (.remotion) dans la machine, là où Remotion l'attend (remotion-bundle/)
async function copierMontage(machine: Sandbox) {
  const racine = path.join(process.cwd(), ".remotion");
  const fichiers: { path: string; content: Buffer }[] = [];
  const dossiers = new Set<string>(["remotion-bundle"]);
  const parcourir = async (dossier: string) => {
    for (const e of await fs.readdir(dossier, { withFileTypes: true })) {
      const complet = path.join(dossier, e.name);
      const relatif = "remotion-bundle/" + path.relative(racine, complet).split(path.sep).join("/");
      if (e.isDirectory()) { dossiers.add(relatif); await parcourir(complet); }
      else fichiers.push({ path: relatif, content: await fs.readFile(complet) });
    }
  };
  await parcourir(racine);
  const mk = await machine.runCommand({ cmd: "mkdir", args: ["-p", ...dossiers] });
  if (mk.exitCode !== 0) throw new Error("Impossible de préparer la machine de montage : " + (await mk.stderr()));
  for (let i = 0; i < fichiers.length; i += 40) await machine.writeFiles(fichiers.slice(i, i + 40));
}

// Remotion range une glibc récente dans /tmp, qui ne survit pas à la sauvegarde : on la remet si besoin
const GLIBC = `set -e
if [ ! -e /tmp/glibc235/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2 ]; then
  mkdir -p /tmp/glibc235 && cd /tmp
  curl -fsSL -o libc6.deb https://launchpadlibrarian.net/612471225/libc6_2.35-0ubuntu3.1_amd64.deb || curl -fsSL -o libc6.deb https://remotion.media/libc6_2.35-0ubuntu3.1_amd64.deb
  ar x libc6.deb && zstd -q -f -d data.tar.zst -o data.tar && tar xf data.tar -C /tmp/glibc235 --strip-components=1
  rm -f libc6.deb data.tar data.tar.zst control.tar.zst debian-binary
fi`;

async function remettreGlibc(machine: Sandbox) {
  const r = await machine.runCommand({ cmd: "bash", args: ["-c", GLIBC] });
  if (r.exitCode !== 0) throw new Error("Préparation de la machine impossible : " + (await r.stderr()).slice(0, 300));
}

// La sauvegarde de NOTRE machine (la liste de Vercel contient aussi celles des autres projets du compte) :
// son identifiant est rangé dans le Blob store du projet
const CLE = "montage/sauvegarde.json";
const ACCES = ["private", "public"] as const;

async function lireSauvegarde(): Promise<string | null> {
  for (const access of ACCES) {
    try {
      const b = await get(CLE, { access, useCache: false });
      if (b) return (JSON.parse(await new Response(b.stream).text()) as { id?: string }).id ?? null;
      return null;
    } catch { /* l'autre type d'accès */ }
  }
  return null;
}

async function ecrireSauvegarde(id: string) {
  for (const access of ACCES) {
    try {
      await put(CLE, JSON.stringify({ id, le: new Date().toISOString() }), { access, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
      return;
    } catch (e) { if (access === "public") throw e; }
  }
}

// La machine prête (Chrome + Remotion) : notre sauvegarde, sinon on en crée une (30 s à 2 min, une seule fois)
async function machinePrete(dire: (m: Message) => Promise<void>) {
  const id = await lireSauvegarde().catch(() => null);
  if (id) {
    try {
      const s = await Snapshot.get({ snapshotId: id });
      if (s.status === "created") {
        await dire({ type: "etape", texte: "On prépare la table de montage", progres: 0.05 });
        return await Sandbox.create({ source: { type: "snapshot", snapshotId: id }, resources: RESSOURCES, timeout: DUREE_MACHINE });
      }
    } catch (e) {
      console.warn("montage : sauvegarde inutilisable", e);
    }
  }
  await dire({ type: "etape", texte: "Première fois : on installe la table de montage (1 min)", progres: 0.02 });
  const neuve = await createSandbox({
    resources: RESSOURCES,
    onProgress: async ({ progress }) => dire({ type: "etape", texte: "Installation de la table de montage", progres: 0.02 + progress * 0.2 }),
  });
  const sauvegarde = await neuve.snapshot({ expiration: 0 }); // la sauvegarde arrête cette machine
  await ecrireSauvegarde(sauvegarde.snapshotId);
  return await Sandbox.create({ source: { type: "snapshot", snapshotId: sauvegarde.snapshotId }, resources: RESSOURCES, timeout: DUREE_MACHINE });
}

export async function POST(req: Request) {
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!jeton || !url || !cle) return Response.json({ erreur: "Connecte-toi pour monter ton Reel." }, { status: 401 });

  // Un client Supabase avec les droits de la créatrice : la RLS s'applique comme dans l'app
  const sb = createClient(url, cle, { global: { headers: { Authorization: `Bearer ${jeton}` } }, auth: { persistSession: false } });
  const { data: moi } = await sb.auth.getUser(jeton);
  if (!moi.user) return Response.json({ erreur: "Session expirée : reconnecte-toi." }, { status: 401 });

  let corps: { post_id?: string; props?: Record<string, unknown> };
  try { corps = await req.json(); } catch { corps = {}; }
  const { data: post } = await sb.from("post").select("id, creatrice_id").eq("id", corps.post_id ?? "").maybeSingle();
  if (!post || !corps.props) return Response.json({ erreur: "Post introuvable." }, { status: 404 });

  const flux = new TransformStream();
  const ecrivain = flux.writable.getWriter();
  const encodeur = new TextEncoder();
  let ouvert = true;
  const dire = async (m: Message) => {
    if (!ouvert) return;
    try { await ecrivain.write(encodeur.encode(`data: ${JSON.stringify(m)}\n\n`)); } catch { ouvert = false; }
  };

  const travail = async () => {
    let machine: Sandbox | null = null;
    try {
      machine = await machinePrete(dire);
      await dire({ type: "etape", texte: "On prépare ton montage", progres: 0.25 });
      await Promise.all([copierMontage(machine), remettreGlibc(machine)]);

      const { sandboxFilePath } = await renderMediaOnVercel({
        sandbox: machine,
        compositionId: "reel",
        inputProps: { ...corps.props, serveur: true },
        codec: "h264",
        audioCodec: "aac",
        crf: 20,
        // Par défaut, Remotion compresse chaque image en JPEG 80 avant la vidéo : on perdait du détail pour rien
        jpegQuality: 96,
        // Une image à la fois : à plusieurs, Chrome répète parfois des bandes de l'image (effet mosaïque)
        concurrency: 1,
        chromiumOptions: { gl: "swangle" }, // pour l'étalonnage (WebGL) sans carte graphique
        colorSpace: "bt709", // les couleurs attendues par les téléphones et Instagram
        timeoutInMilliseconds: 60_000,
        onProgress: async (p) => {
          if (p.stage === "render-progress") await dire({ type: "etape", texte: "On monte ton Reel", progres: 0.3 + p.overallProgress * 0.6 });
        },
      });

      await dire({ type: "etape", texte: "On range ton Reel", progres: 0.93 });
      const fichier = await machine.readFileToBuffer({ path: sandboxFilePath });
      if (!fichier) throw new Error("Le Reel est monté mais introuvable sur le serveur.");
      const chemin = `${post.creatrice_id}/${post.id}/reel.mp4`;
      const { error } = await sb.storage.from("medias").upload(chemin, fichier, { contentType: "video/mp4", upsert: true });
      if (error) throw new Error("Le Reel est monté mais pas enregistré : " + error.message);
      await dire({ type: "fini", taille: fichier.length });
    } catch (e) {
      console.error("montage serveur :", e);
      await dire({ type: "erreur", message: e instanceof Error ? e.message : String(e) });
    } finally {
      await machine?.stop().catch(() => {});
      if (ouvert) await ecrivain.close().catch(() => {});
    }
  };

  waitUntil(travail());
  return new Response(flux.readable, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
