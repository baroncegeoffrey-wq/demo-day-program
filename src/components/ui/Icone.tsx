// Les icônes de l'app, dessinées au trait comme dans le prototype (24 x 24, trait de 1,8).

const TRACES = {
  accueil: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  idees: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18",
  plus: "M12 5v14M5 12h14",
  calendrier: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 4v4M16 4v4",
  stats: "M6 20V12M12 20V5M18 20v-6",
  croix: "M6 6l12 12M18 6 6 18",
  coeur: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  gauche: "M15 5l-7 7 7 7",
  droite: "M9 5l7 7-7 7",
  fleche: "M5 12h14M13 6l6 6-6 6",
  todo: "M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1zM7 6H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1M9 13l2 2 4-4",
  camera: "M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  coche: "M5 12.5 10 17 19 7",
  recharger: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  marque: "M6 3h12v18l-6-4-6 4z",
  bulle: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  oeil: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
} as const;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, taille = 22, plein = false }: { nom: NomIcone; taille?: number; plein?: boolean }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill={plein ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={TRACES[nom]} />
    </svg>
  );
}
