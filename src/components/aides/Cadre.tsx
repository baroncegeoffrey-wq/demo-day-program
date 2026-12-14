// Schéma de cadrage d'un plan : un écran de téléphone (format 9:16) avec ce qu'il y a dedans.
// Dessiné à partir du JSON du storyboard, sans IA d'images : gratuit et toujours disponible.

type Position = "gauche" | "centre" | "droite";
type Cadrage = "tres_large" | "large" | "moyen" | "serre" | "gros_plan" | "detail";

export interface CadreProps {
  cadrage: Cadrage;
  figures: { label: string; position: Position }[];
  angle?: string;
  mouvement?: string;
  sombre?: boolean; // sur fond prune (cartes du storyboard) : couleurs claires
}

// Taille des silhouettes selon le cadrage (1 = plan moyen)
const ECHELLE: Record<Cadrage, number> = { tres_large: 0.35, large: 0.55, moyen: 0.85, serre: 1.15, gros_plan: 1.6, detail: 2.2 };
const X: Record<Position, number> = { gauche: 28, centre: 45, droite: 62 };
const COULEURS = ["#0F7D74", "#2B1B3D", "#6E6278"]; // lagon, prune, gris prune (design du prototype)
const COULEURS_SOMBRE = ["#7FD3C9", "#FFF8EC", "#C9B8D8"]; // lagon clair, crème, mauve clair

// Les anciens storyboards dessinaient parfois une seule figure « Couple » : on la sépare en deux personnes
function separerCouple(figures: CadreProps["figures"]): CadreProps["figures"] {
  if (figures.length === 1 && /couple|vous deux|les deux|duo/i.test(figures[0].label)) {
    return [{ label: "Lui", position: "gauche" }, { label: "Elle", position: "droite" }];
  }
  return figures;
}

const MOUVEMENT_FLECHE: Record<string, string> = {
  travelling: "M20 128 L70 128", panoramique: "M25 128 Q45 118 65 128", zoom: "M45 120 L45 132",
};

export function Cadre({ cadrage, figures: brutes, mouvement, sombre = false }: CadreProps) {
  const figures = separerCouple(brutes);
  const couleurs = sombre ? COULEURS_SOMBRE : COULEURS;
  const s = ECHELLE[cadrage] ?? 0.85;
  const r = 8 * s;
  const yTete = 58 - r * 1.6;
  return (
    <svg viewBox="0 0 90 140" width="100%" height="100%" role="img" aria-label={`Cadrage ${cadrage.replace("_", " ")}`}>
      {/* Règle des tiers */}
      <g stroke="currentColor" strokeOpacity={0.18} strokeWidth={0.5} strokeDasharray="2 2">
        <line x1="30" y1="0" x2="30" y2="140" /><line x1="60" y1="0" x2="60" y2="140" />
        <line x1="0" y1="46.7" x2="90" y2="46.7" /><line x1="0" y1="93.3" x2="90" y2="93.3" />
      </g>
      {figures.length === 0 && (
        <text x="45" y="72" textAnchor="middle" fontSize="7" fill="currentColor" opacity={0.5}>décor / objet</text>
      )}
      {figures.map((f, i) => {
        const cx = X[f.position] ?? 45;
        const c = couleurs[i % couleurs.length];
        return (
          <g key={i}>
            <circle cx={cx} cy={yTete} r={r} fill={c} />
            <rect x={cx - r * 1.3} y={yTete + r * 1.15} width={r * 2.6} height={r * 5} rx={r} fill={c} />
            <text x={cx} y={Math.min(132, yTete + r * 7.2)} textAnchor="middle" fontSize="6.5" fill="currentColor">{f.label}</text>
          </g>
        );
      })}
      {mouvement && MOUVEMENT_FLECHE[mouvement] && (
        <path d={MOUVEMENT_FLECHE[mouvement]} stroke="currentColor" strokeWidth={1.2} fill="none" markerEnd="url(#fleche)" opacity={0.7} />
      )}
      <defs>
        <marker id="fleche" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L6 3 L0 6 z" fill="currentColor" />
        </marker>
      </defs>
    </svg>
  );
}
