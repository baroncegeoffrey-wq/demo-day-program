// Point d'entrée Remotion pour rendre un Reel sur ordinateur (voir scripts/rendu-reel.mjs).
// C'est le même montage que dans l'app : src/components/reel/ReelComposition.tsx
import { Composition, registerRoot } from "remotion";
import { ReelComposition, dureeReel, FPS, LARGEUR, HAUTEUR, type ReelProps } from "../src/components/reel/ReelComposition";

const Racine = () => (
  <Composition
    id="reel"
    component={ReelComposition}
    width={LARGEUR}
    height={HAUTEUR}
    fps={FPS}
    durationInFrames={FPS}
    defaultProps={{ plans: [], compte: "magwear" } as ReelProps}
    calculateMetadata={({ props }) => ({ durationInFrames: dureeReel((props as ReelProps).plans) })}
  />
);
registerRoot(Racine);
