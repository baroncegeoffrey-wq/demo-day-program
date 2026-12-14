// Petits formats d'affichage partagés par les écrans.

// 420 → "420", 4 100 → "4,1 k", 88 000 → "88 k", 4 004 964 → "4 M"
export function nombre(n: number | null | undefined): string {
  if (n === null || n === undefined) return "?";
  const court = (x: number, unite: string) => `${x.toFixed(x >= 10 ? 0 : 1).replace(".0", "").replace(".", ",")} ${unite}`;
  if (n >= 1_000_000) return court(n / 1_000_000, "M");
  if (n >= 1_000) return court(n / 1_000, "k");
  return String(n);
}

// Le lundi de la semaine en cours, en court : « 14 déc. »
export function lundiCourt(d = new Date()): string {
  const l = new Date(d);
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return l.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

// « jeudi 17 décembre »
export function jourLong(date: string | null | undefined): string {
  if (!date) return "";
  return new Date(date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}
