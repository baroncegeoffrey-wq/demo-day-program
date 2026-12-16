// La grille des tiers, posée sur l'image : comme celle de l'appareil photo du téléphone.
export function Grille() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {["left-1/3 inset-y-0 w-px", "left-2/3 inset-y-0 w-px", "top-1/3 inset-x-0 h-px", "top-2/3 inset-x-0 h-px"].map((c) => (
        <span key={c} className={`absolute bg-white/70 shadow-[0_0_2px_rgba(0,0,0,.55)] ${c}`} />
      ))}
    </span>
  );
}
