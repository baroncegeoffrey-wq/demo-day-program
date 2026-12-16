"use client";
// « Aperçu de ton Reel » : un seul écran, AVANT le storyboard. Il montre à la créatrice ce qu'elle va filmer
// et à quoi ressemblera son Reel une fois monté. C'est seulement de l'affichage (rien n'est enregistré).
//
//   « Aperçu de ton Reel »              5 plans · 12 s · pour jeudi 17
//   [ lecteur 9:16 ]                    le montage simulé : les extraits de l'original dans l'ordre des plans,
//                                       en boucle, avec le texte à l'écran et « Plan 2/5 » ; sans son, un toucher l'active
//   ▬▬▬|▬▬|▬▬▬▬|▬|▬▬                    la frise : un segment par plan, à la taille de sa durée ; toucher = sauter au plan
//   [carte][carte][carte]…              une carte par plan : miniature, « Plan 1 · 2 s · L'accroche », ce qu'on filme
//   Au montage, l'app coupe tes plans…
//   [ Suivant : ma musique → ]          choisir le son, puis le storyboard (« C'est parti, je filme » si c'est déjà fait)
//
// Sans la vidéo (Meta ne la donne pas, souvent à cause d'une musique sous licence) : la couverture à la place
// du lecteur, et sur chaque carte son minutage avec « Revoir sur Instagram ».
// Le lecteur prend toute la largeur : sur un écran court, la page défile et le bouton reste collé en bas.
// Exemple : Léa voit son futur Reel défiler (ses mains, la bague, le texte « 3 gestes »), puis touche « C'est parti ».

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icone } from "@/components/ui/Icone";
import { Feuille } from "@/components/ui/Feuille";
import { ReelSource } from "./ReelSource";
import type { Plan, Storyboard } from "../../../supabase/functions/_shared/aides";

const ROLE: Record<string, string> = { accroche: "L'accroche", coeur: "Le cœur", chute: "La chute" };

const secondes = (mss: string | null) => {
  const m = mss?.match(/^(\d+):(\d{1,2})(?:\.(\d))?$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 10 : 0) : null;
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Où commence et finit chaque plan dans l'original
function bornes(plans: Plan[]) {
  let cumul = 0;
  return plans.map((p) => {
    const debut = secondes(p.debut_source) ?? cumul;
    cumul = debut + p.duree_s;
    return { debut, fin: debut + Math.max(1, p.duree_s) };
  });
}
// Un seul plan (vidéo en plan fixe, voir le storyboard) : on le filme d'une traite, ce n'est pas une « accroche »
const roleDe = (p: Plan, i: number, n: number) =>
  n === 1 ? "D'une traite" : ROLE[p.role ?? (i === 0 ? "accroche" : i === n - 1 ? "chute" : "coeur")] ?? "";

// Miniature d'un plan : la couverture d'abord, puis l'image de l'extrait par-dessus dès qu'elle est chargée.
// Si l'image de l'extrait ne vient pas (souvent sur iPhone), la couverture reste : jamais de carré noir.
function Miniature({ source, image, debut, numero }: { source: string | null; image: string | null; debut: number; numero: number }) {
  const [prete, setPrete] = useState(false);
  return (
    <span className="relative block aspect-[9/16] h-full overflow-hidden rounded-xl bg-plum">
      {image
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={image} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        : <span className="absolute inset-0 grid place-items-center font-titre text-lg text-cream/70">{numero}</span>}
      {source && (
        <video src={`${source}#t=${(debut + 0.1).toFixed(1)}`} muted playsInline preload="metadata" aria-hidden
          onLoadedData={() => setPrete(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity ${prete ? "opacity-100" : "opacity-0"}`} />
      )}
    </span>
  );
}

export interface ApercuStoriesProps {
  storyboard: Storyboard;
  urlPost: string;
  source: string | null;   // vidéo d'origine (lien temporaire)
  apercu?: string | null;  // couverture de l'original
  quand?: string;
  onFilmer: () => void;    // ouvre le choix de la musique, ou le storyboard si elle est déjà choisie
  musiqueChoisie?: boolean;
}

export function ApercuStories({ storyboard, urlPost, source, apercu = null, quand, onFilmer, musiqueChoisie = false }: ApercuStoriesProps) {
  const plans = storyboard.plans;
  const n = plans.length;
  const temps = useMemo(() => bornes(plans), [plans]); // stable : le montage simulé ne doit pas repartir à chaque image
  const total = plans.reduce((s, p) => s + p.duree_s, 0);

  const [cur, setCur] = useState(0);
  const [avance, setAvance] = useState(0); // 0 à 1 dans le plan en cours (pour la frise)
  const [son, setSon] = useState(false);
  const [info, setInfo] = useState(false);
  const [instagram, setInstagram] = useState<{ titre: string; aide?: string } | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const curRef = useRef(0);
  const rangee = useRef<HTMLDivElement>(null);

  // Sauter à un plan : la vidéo se cale au début de son extrait
  const aller = useCallback((i: number) => {
    curRef.current = i;
    setCur(i); setAvance(0);
    const v = video.current;
    if (v && v.readyState >= 1) { v.currentTime = temps[i].debut; v.play().catch(() => {}); }
  }, [temps]);

  // Le montage simulé : à la fin d'un extrait, on saute au début du suivant (et après le dernier, au premier)
  useEffect(() => {
    const v = video.current;
    if (!v || !source || !n) return;
    let image = 0;
    const caler = () => { v.currentTime = temps[curRef.current].debut; };
    const tour = () => {
      const i = curRef.current, { debut, fin } = temps[i];
      if (!v.paused && v.readyState >= 2) {
        if (v.currentTime >= fin - 0.04 || v.currentTime < debut - 0.5) {
          const suivant = (i + 1) % n;
          curRef.current = suivant;
          setCur(suivant); setAvance(0);
          v.currentTime = temps[suivant].debut;
        } else {
          setAvance(Math.min(1, Math.max(0, (v.currentTime - debut) / (fin - debut))));
        }
      }
      image = requestAnimationFrame(tour);
    };
    const fini = () => { curRef.current = 0; setCur(0); caler(); v.play().catch(() => {}); };
    v.addEventListener("loadedmetadata", caler);
    v.addEventListener("ended", fini);
    if (v.readyState >= 1) caler();
    image = requestAnimationFrame(tour);
    return () => { cancelAnimationFrame(image); v.removeEventListener("loadedmetadata", caler); v.removeEventListener("ended", fini); };
  }, [source, temps, n]);

  // La carte du plan en cours reste visible dans la rangée (sans faire bouger la page)
  useEffect(() => {
    const r = rangee.current, c = r?.children[cur] as HTMLElement | undefined;
    if (r && c) r.scrollTo({ left: c.offsetLeft - (r.clientWidth - c.clientWidth) / 2, behavior: "smooth" });
  }, [cur]);

  const plan = plans[cur];
  const revoir = (i: number) => setInstagram({
    titre: `Plan ${i + 1} : de ${mmss(temps[i].debut)} à ${mmss(temps[i].fin)}`,
    aide: `Lance la vidéo et regarde le moment de ${mmss(temps[i].debut)} à ${mmss(temps[i].fin)}.`,
  });

  return (
    <>
      <div>
        <h1 className="m-0 text-[24px] leading-tight">Aperçu de <em>ton Reel</em></h1>
        <p className="m-0 text-[13px] text-muted">{n} plan{n > 1 ? "s" : ""} · {total} s{quand ? ` · pour ${quand}` : ""}</p>
      </div>

      {/* Le lecteur : le montage simulé */}
      {/* Calé sur la largeur de l'écran (jamais rétréci pour tout faire tenir : la page défile si besoin) */}
      <div className="relative aspect-[9/16] w-full flex-none overflow-hidden rounded-[18px] bg-plum">
        {source ? (
          <video ref={video} src={source} poster={apercu ?? undefined} muted={!son} autoPlay playsInline preload="auto"
            onClick={() => setSon((x) => !x)} className="h-full w-full cursor-pointer object-contain" />
        ) : apercu ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={apercu} alt="Le Reel d'origine" draggable={false} className="h-full w-full object-contain" />
        ) : null}

        {plan?.texte_ecran && (
          <span className="pointer-events-none absolute inset-x-4 top-[22%] mx-auto w-fit max-w-[88%] rounded-lg bg-plum/85 px-3 py-1.5 text-center font-titre text-[16px] font-semibold leading-tight text-cream">
            {plan.texte_ecran}
          </span>
        )}
        <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-plum/75 px-2 py-0.5 text-[11px] font-extrabold text-cream">{n === 1 ? "Une seule prise" : `Plan ${cur + 1}/${n}`}</span>
        {/* Le « i » : petit, mais une zone de toucher de 44 px */}
        <button type="button" onClick={() => setInfo(true)} aria-label="Pourquoi ça marche"
          className="absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-cream/90 font-serif text-[15px] italic text-plum shadow">i</span>
        </button>
        {source ? (
          // Le son, comme sur Instagram : une petite icône ronde en bas à droite
          <button type="button" onClick={() => setSon((x) => !x)} aria-label={son ? "Couper le son" : "Activer le son"}
            className="absolute bottom-0.5 right-0.5 grid h-11 w-11 place-items-center">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-plum/70 text-white">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
                {son
                  ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>
                  : <><path d="m16 9 6 6" /><path d="m22 9-6 6" /></>}
              </svg>
            </span>
          </button>
        ) : (
          <button type="button" onClick={() => setInstagram({ titre: "L'original" })}
            className="absolute inset-x-0 bottom-3 mx-auto flex min-h-11 w-fit items-center rounded-full bg-cream/95 px-4 text-[13px] font-extrabold text-plum shadow-md">
            ▶ Regarder sur Instagram
          </button>
        )}
      </div>

      {/* La frise du montage : un segment par plan, à la taille de sa durée */}
      <div className="flex h-6 items-center gap-1" role="group" aria-label="Frise du montage">
        {plans.map((p, i) => (
          <button key={p.numero} type="button" onClick={() => aller(i)} aria-label={`Plan ${i + 1}, ${p.duree_s} secondes`}
            style={{ flexGrow: Math.max(0.5, p.duree_s) }}
            className="relative h-full min-w-3 basis-0 py-2">
            <span className={`relative block h-full overflow-hidden rounded-full ${i === cur ? "bg-plum/25" : "bg-line"}`}>
              {i === cur && <span className="absolute inset-y-0 left-0 rounded-full bg-plum" style={{ width: source ? `${avance * 100}%` : "100%" }} />}
            </span>
          </button>
        ))}
      </div>

      {/* Une carte par plan */}
      <div ref={rangee} className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {plans.map((p, i) => (
          <div key={p.numero}
            className={`card flex w-[210px] flex-none snap-center gap-2.5 !p-2 transition ${i === cur ? "!border-plum shadow-md" : "opacity-75"}`}>
            <button type="button" onClick={() => aller(i)} aria-label={`Aller au plan ${i + 1}`} className="h-[84px] flex-none">
              <Miniature source={source} image={apercu} debut={temps[i].debut} numero={i + 1} />
            </button>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
              <button type="button" onClick={() => aller(i)} className="flex flex-col gap-0.5 text-left">
                <span className="text-[12px] font-extrabold text-muted">Plan {i + 1} · {p.duree_s} s · {roleDe(p, i, n)}</span>
                <span className="line-clamp-2 text-[13px] font-bold leading-snug">{p.titre_court || p.action}</span>
              </button>
              {!source && (
                <>
                  <span className="text-[11px] text-muted">de {mmss(temps[i].debut)} à {mmss(temps[i].fin)}</span>
                  <button type="button" onClick={() => revoir(i)} className="lien self-start text-[12px]">Revoir sur Instagram</button>
                </>
              )}
            </span>
          </div>
        ))}
      </div>

      <p className="m-0 text-center text-[12px] text-muted">Au montage, l&apos;app coupe tes plans, ajoute les textes et la musique.</p>

      {/* Toujours visible, collé en bas de l'écran */}
      <div className="sticky bottom-0 z-20 -mx-5 mt-auto bg-[linear-gradient(rgba(255,248,236,0),var(--cream)_38%)] px-5 pb-4 pt-5">
        <button className="btn" onClick={onFilmer}>{musiqueChoisie ? "C'est parti, je filme" : "Suivant : ma musique"} <Icone nom="fleche" taille={18} /></button>
      </div>

      {/* « i » : pourquoi ça marche, et ce qu'on adapte pour ta marque */}
      <Feuille ouverte={info} onFermer={() => setInfo(false)} titre={storyboard.titre}>
        {storyboard.concept && <p className="m-0 font-titre text-lg leading-snug">{storyboard.concept}</p>}
        <p className="m-0 text-[15px]"><b className="text-plum">Pourquoi ça marche :</b> {storyboard.pourquoi_ca_marche}</p>
        {storyboard.adaptation && <p className="m-0 text-[15px]"><b className="text-plum">Pour ta marque :</b> {storyboard.adaptation}</p>}
      </Feuille>

      {/* Sans fichier vidéo : le lecteur Instagram */}
      <Feuille ouverte={instagram !== null} onFermer={() => setInstagram(null)} titre={instagram?.titre ?? "L'original"}>
        {instagram?.aide && <p className="m-0 text-sm text-muted">{instagram.aide}</p>}
        <div className="overflow-hidden rounded-[14px] bg-white"><ReelSource url={urlPost} /></div>
        <a href={urlPost} target="_blank" rel="noreferrer" className="btn btn-ghost">Ouvrir dans Instagram ↗</a>
      </Feuille>
    </>
  );
}
