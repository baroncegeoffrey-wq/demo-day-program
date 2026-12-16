"use client";
// Le bloc « Ton Reel » de l'écran du post.
// Dès que tous les plans sont filmés, le Reel se monte tout seul dans le téléphone (sans bouton),
// puis il est enregistré. Si un clip change, il est remonté. Tant qu'il manque des plans,
// on montre l'aperçu animé (le même montage, joué en direct), avec des cases « Plan N à filmer ».

import { useCallback, useEffect, useRef, useState } from "react";
import { Player } from "@remotion/player";
import { ReelComposition, dureeReel, FPS, LARGEUR, HAUTEUR, type PlanReel } from "@/components/reel/ReelComposition";
import { Icone } from "@/components/ui/Icone";
import { supabase } from "@/lib/supabase";
import { envoyerReel, lireReel, monterReel, monterSurServeur, peutMonter, type ReelMonte } from "@/lib/montage";
import { corrigerPlans } from "@/lib/lumiere";
import type { Post } from "@/lib/posts";
import { REGLAGES_DEFAUT, type Reglages, type StyleMontage } from "../../../supabase/functions/_shared/montage";

type Etat =
  | { e: "verif" }
  | { e: "apercu" }                                   // il manque des plans
  | { e: "montage"; progres: number; envoi: boolean; texte?: string } // en cours
  | { e: "pret"; reel: ReelMonte }
  | { e: "impossible"; raison: string };

export function MonteurReel({ post, plans, compte, dernierClip, surPret, reglages = REGLAGES_DEFAUT, musique = null, musiqueDebut = 0, enAttente = false, style = "dynamique" }: {
  post: Pick<Post, "id" | "creatrice_id">;
  plans: PlanReel[];
  compte: string;
  dernierClip: string | null; // dernière modification (clip ou réglages) : si elle est plus récente que le Reel, on remonte
  surPret?: (pret: boolean) => void;
  reglages?: Reglages;
  musique?: string | null;    // le son choisi, mixé dans le Reel
  musiqueDebut?: number;      // où commence le son (son de l'original)
  enAttente?: boolean;        // le son n'est pas encore choisi : on ne monte pas tout de suite
  style?: StyleMontage;       // le style de montage d'après la niche
}) {
  const [etat, setEtat] = useState<Etat>({ e: "verif" });
  const lance = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const [avecSon, setAvecSon] = useState(false);

  // Écouter le Reel monté : la musique est déjà mixée dedans, il suffit d'activer le son
  function ecouterAvecMusique() {
    const v = video.current;
    if (!v) return;
    if (avecSon) { v.muted = true; setAvecSon(false); return; }
    v.currentTime = 0; v.muted = false; v.volume = 1; v.loop = false;
    v.play().catch(() => {});
    v.onended = () => { setAvecSon(false); v.muted = true; v.loop = true; v.play().catch(() => {}); };
    setAvecSon(true);
  }
  const complet = plans.length > 0 && plans.every((p) => p.src);
  const props = { plans, compte: compte.replace(/^@/, ""), reglages, style };
  const cle = (musique ?? "") + musiqueDebut + style + plans.map((p) => p.src ?? "-").join("|") + JSON.stringify(reglages) + JSON.stringify(plans.map((p) => [p.texte_ecran, p.duree_s, p.vitesse, p.debut_s, p.recadrage, p.fige]));

  const monter = useCallback(async () => {
    const sb = supabase();
    setEtat({ e: "montage", progres: 0, envoi: false, texte: "On règle la lumière" });
    const corriges = await corrigerPlans(plans);
    const tout = { plans: corriges, compte: compte.replace(/^@/, ""), reglages, musique, musique_debut_s: musiqueDebut, style };
    // 1. Sur le serveur : fluide et pro, quel que soit le téléphone
    setEtat({ e: "montage", progres: 0, envoi: false, texte: "On lance le montage" });
    try {
      await monterSurServeur(sb, post.id, tout, dureeReel(corriges, reglages, style), (texte, p) => setEtat({ e: "montage", progres: p, envoi: false, texte }));
      const reel = await lireReel(sb, post);
      if (reel) { setEtat({ e: "pret", reel }); return; }
    } catch (e) {
      console.warn("Montage serveur impossible, on monte dans le téléphone :", e);
    }
    // 2. Secours : dans le téléphone
    const verif = await peutMonter();
    if (!verif.ok) { setEtat({ e: "impossible", raison: verif.raison || "Ce navigateur ne sait pas encore monter de vidéo." }); return; }
    setEtat({ e: "montage", progres: 0, envoi: false });
    try {
      const progres = (p: number) => setEtat({ e: "montage", progres: p, envoi: false });
      let fichier: Blob;
      try {
        fichier = await monterReel(tout, progres);
      } catch (e) {
        if (!musique) throw e;
        console.warn("Montage avec la musique impossible, on monte sans :", e);
        fichier = await monterReel({ plans: corriges, compte: compte.replace(/^@/, ""), reglages, style }, progres);
      }
      setEtat({ e: "montage", progres: 1, envoi: true });
      await envoyerReel(sb, post, fichier);
      const reel = await lireReel(sb, post);
      setEtat(reel ? { e: "pret", reel } : { e: "pret", reel: { url: URL.createObjectURL(fichier), fait_le: new Date().toISOString() } });
    } catch (e) {
      setEtat({ e: "impossible", raison: (e as Error).message });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, post.id]);

  // Au chargement : un Reel à jour existe ? Sinon, on le monte si tous les plans sont là.
  useEffect(() => {
    lance.current = false; // nouveaux clips ou nouveaux réglages : on peut remonter
    let fini = false;
    (async () => {
      const reel = await lireReel(supabase(), post);
      if (fini) return;
      const aJour = reel && (!dernierClip || new Date(reel.fait_le) >= new Date(dernierClip));
      if (aJour) { setEtat({ e: "pret", reel: reel! }); return; }
      if (!complet || enAttente) { setEtat({ e: "apercu" }); return; }
      if (!lance.current) { lance.current = true; monter(); }
    })();
    return () => { fini = true; };
  }, [cle, dernierClip, complet, enAttente, post, monter]);

  useEffect(() => { surPret?.(etat.e === "pret"); }, [etat.e, surPret]);

  const cadre = "relative mx-auto aspect-[9/16] w-[78%] max-w-[300px] overflow-hidden rounded-[22px] bg-plum shadow-[0_18px_40px_-18px_rgba(43,27,61,.55)]";

  if (etat.e === "pret") {
    return (
      <div className="flex flex-col gap-2">
        <div className={cadre}>
          <video ref={video} src={etat.reel.url} className="h-full w-full object-cover" playsInline loop autoPlay muted />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-lagoon px-2.5 py-1 text-[11px] font-extrabold text-white">✓ Monté</span>
        </div>
        <button onClick={ecouterAvecMusique} className="btn btn-ghost !min-h-11 self-center !w-auto !px-5 !text-sm">
          {avecSon ? "■ Couper le son" : musique ? "▶ Écouter avec la musique" : "▶ Écouter avec le son"}
        </button>
        <div className="flex items-center justify-center gap-4 text-sm">
          <a href={etat.reel.url} download="mon-reel.mp4" className="lien">Télécharger</a>
          <button className="lien" onClick={() => { lance.current = true; monter(); }}>Remonter</button>
        </div>
      </div>
    );
  }

  const enMontage = etat.e === "montage";
  return (
    <div className="flex flex-col gap-2">
      <div className={cadre}>
        <Player
          component={ReelComposition}
          inputProps={{ ...props, musique, musique_debut_s: musiqueDebut }}
          durationInFrames={dureeReel(plans, reglages, style)}
          fps={FPS}
          compositionWidth={LARGEUR}
          compositionHeight={HAUTEUR}
          style={{ width: "100%", height: "100%" }}
          autoPlay={!enMontage}
          loop
          initiallyMuted
          controls={!enMontage}
          acknowledgeRemotionLicense
        />
        {enMontage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-plum/80 px-6 text-center text-white">
            <span className="text-[13px] font-extrabold uppercase tracking-wide text-[#7FD3C8]">✦ Montage automatique</span>
            <b className="font-titre text-[22px] leading-tight">{etat.envoi ? "On enregistre ton Reel" : etat.texte ?? "On monte ton Reel"}</b>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-[#7FD3C8] transition-[width]" style={{ width: `${Math.round(etat.progres * 100)}%` }} />
            </div>
            <span className="text-[13px] text-white/80">{etat.envoi ? "Presque fini" : `${Math.round(etat.progres * 100)} %${etat.texte ? "" : ", reste sur cet écran"}`}</span>
          </div>
        )}
      </div>
      {etat.e === "apercu" && <p className="m-0 text-center text-[13px] text-muted">{enAttente && complet
        ? "Tous tes plans sont là. Choisis ton son juste en dessous : le montage se cale dessus."
        : "Aperçu en direct. Le Reel se monte tout seul quand tous les plans sont filmés."}</p>}
      {etat.e === "impossible" && (
        <p className="insight m-0 flex items-start gap-2"><Icone nom="recharger" taille={18} />
          <span>Montage impossible ici : {etat.raison} Ouvre l&apos;app dans Chrome ou Safari à jour, ou <button className="lien" onClick={() => monter()}>réessaie</button>.</span>
        </p>
      )}
    </div>
  );
}
