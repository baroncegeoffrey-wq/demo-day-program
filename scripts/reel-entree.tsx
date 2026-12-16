// Point d'entrée Remotion pour rendre un Reel sur ordinateur (voir scripts/rendu-reel.mjs).
// C'est le même montage que dans l'app : src/components/reel/ReelComposition.tsx
import { Composition, registerRoot } from "remotion";
import { ReelComposition, dureeReel, FPS, LARGEUR, HAUTEUR, type ReelProps } from "../src/components/reel/ReelComposition";
import { ReelVelocity, type VelocityProps } from "../src/components/reel/ReelVelocity";

const Racine = () => (
  <>
  <Composition
    id="velocity"
    component={ReelVelocity}
    width={LARGEUR}
    height={HAUTEUR}
    fps={FPS}
    durationInFrames={FPS}
    defaultProps={{ morceaux: [], textes: [], coups: [], musique: null, compte: "magwear", fin_de: 0 } as VelocityProps}
    calculateMetadata={({ props }) => ({ durationInFrames: (props as VelocityProps).fin_de + 48 })}
  />
  <Composition
    id="reel"
    component={ReelComposition}
    width={LARGEUR}
    height={HAUTEUR}
    fps={FPS}
    durationInFrames={FPS}
    defaultProps={{ plans: [], compte: "magwear" } as ReelProps}
    calculateMetadata={({ props }) => ({ durationInFrames: dureeReel((props as ReelProps).plans, (props as ReelProps).reglages, (props as ReelProps).style) })}
  />
  </>
);
registerRoot(Racine);
