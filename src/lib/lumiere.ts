// Mesure la lumière de chaque clip avant le montage, pour corriger les plans trop sombres ou trop jaunes.
//
// Exemple avec Léa : elle filme ses bougies le soir et son atelier le matin. Sans correction, les deux plans
// ne vont pas ensemble. Ici, on regarde 3 images de chaque clip, et le montage ramène les deux à la même lumière.

import { mesurerLumiere, type Correction } from "../../supabase/functions/_shared/montage";
import type { PlanReel } from "@/components/reel/ReelComposition";

const cache = new Map<string, Promise<Correction | null>>();
const ATTENTE = 8000; // un clip qui ne répond pas ne bloque pas le montage

function attendre(el: HTMLElement, evenement: string): Promise<void> {
  return new Promise((ok, ko) => {
    el.addEventListener(evenement, () => ok(), { once: true });
    el.addEventListener("error", () => ko(new Error("Clip illisible")), { once: true });
  });
}

async function mesurer(plan: PlanReel): Promise<Correction> {
  const toile = document.createElement("canvas");
  toile.width = 54; toile.height = 96 * 3; // 3 images l'une sous l'autre
  const ctx = toile.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas indisponible");
  if (plan.type === "photo") {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const pret = attendre(img, "load");
    img.src = plan.src!;
    await pret;
    ctx.drawImage(img, 0, 0, toile.width, toile.height);
  } else {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto";
    try {
      const pret = attendre(v, "loadeddata");
      v.src = plan.src!;
      v.load();
      await pret;
      const debut = plan.debut_s ?? 0;
      const passage = plan.duree_s * (plan.vitesse ?? 1);
      for (let i = 0; i < 3; i++) {
        const la = attendre(v, "seeked");
        v.currentTime = Math.max(0.05, Math.min(debut + passage * (0.2 + 0.3 * i), (v.duration || 1) - 0.1));
        await la;
        ctx.drawImage(v, 0, 96 * i, 54, 96);
      }
    } finally {
      v.removeAttribute("src"); v.load();
    }
  }
  return mesurerLumiere(ctx.getImageData(0, 0, toile.width, toile.height).data);
}

// Ajoute sa correction à chaque plan. Un clip qu'on n'arrive pas à mesurer garde son image telle quelle.
export function corrigerPlans(plans: PlanReel[]): Promise<PlanReel[]> {
  return Promise.all(plans.map(async (p) => {
    if (!p.src || p.photo_entiere) return p; // une photo à publier est déjà corrigée (src/lib/photo.ts)
    // Les morceaux d'une même prise partagent une seule mesure, sinon la lumière saute à chaque zoom
    const cle = p.prise ? `${p.src}|prise` : `${p.src}|${p.debut_s ?? 0}|${p.duree_s}|${p.vitesse ?? 1}`;
    if (!cache.has(cle)) {
      const limite = new Promise<null>((ok) => setTimeout(() => ok(null), ATTENTE));
      cache.set(cle, Promise.race([mesurer(p).catch(() => null), limite]));
    }
    const correction = await cache.get(cle)!;
    return correction ? { ...p, correction } : p;
  }));
}
