// Program : l'appel à l'API Gemini, partagé par les fonctions generer-aides et chercher-idees.
// Si un modèle est saturé, à sec ou muet, passe tout de suite au modèle suivant,
// sans dépasser le temps qu'une fonction Supabase a pour répondre.
//
// Secrets : GEMINI_API_KEY (obligatoire), GEMINI_MODEL, GEMINI_MODEL_SECOURS (facultatifs)

export const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.6-flash";
// Chaque modèle a son propre quota gratuit : si l'un est à sec (429) ou indisponible, on passe au suivant.
const RELAIS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const GEMINI_MODELES = [...new Set([GEMINI_MODEL, ...(Deno.env.get("GEMINI_MODEL_SECOURS") ?? "").split(",").map((m) => m.trim()), ...RELAIS].filter(Boolean))];

// La règle : dès qu'un modèle coince (saturé, quota épuisé, muet, réponse vide, introuvable), on passe tout de suite
// au suivant. Si tous coincent, on refait un tour après une courte pause, tant qu'il reste du temps.
const BUDGET_TOTAL_MS = 120_000;       // au-delà, on abandonne et on répond proprement
const ATTENTES_MS = [2_000, 6_000];    // pauses avant le 2e et le 3e tour

// Un modèle qui vient de coincer passe en dernier un moment : on ne l'attend pas à chaque appel.
// Exemple du 17/12 : gemini-3.6-flash ne répondait plus. L'app l'attendait 3 fois 60 s au lieu de passer au suivant.
const PAUSE_SATURE_MS = 60_000;        // saturé : ça revient vite
const PAUSE_LONGUE_MS = 5 * 60_000;    // muet, quota épuisé ou introuvable
const enPause = new Map<string, number>();
export function ordreModeles(modeles: string[], pauses: Map<string, number>, maintenant: number, rapide = false): string[] {
  const liste = rapide ? [...modeles.filter((m) => m.includes("lite")), ...modeles.filter((m) => !m.includes("lite"))] : modeles;
  const occupe = (m: string) => (pauses.get(m) ?? 0) > maintenant;
  return [...liste.filter((m) => !occupe(m)), ...liste.filter(occupe)];
}

export class GeminiSature extends Error {}
// Gemini a répondu, mais sans texte (contenu bloqué ou réponse vide)
export class GeminiVide extends Error {}

// temperature : 0 pour observer (toujours la même réponse), 0,7 pour écrire. budgetMs : temps total accordé.
// rapide : pour un petit texte (une légende), les modèles légers d'abord, et 12 s au plus par essai.
export async function appelerGemini(parts: unknown[], schema: unknown, { temperature = 0.7, budgetMs = BUDGET_TOTAL_MS, rapide = false } = {}): Promise<string> {
  const debut = Date.now();
  const resteMs = () => budgetMs - (Date.now() - debut);
  // Un seul essai ne prend jamais tout le temps : il en reste pour le modèle suivant
  const delaiMs = rapide ? 12_000 : Math.min(60_000, Math.round(budgetMs * 0.55));
  const minimumMs = rapide ? 4_000 : 15_000;
  const abandonnes = new Set<string>();
  let derniere = "", vide = false;

  // Un essai sur un modèle : le texte, ou null s'il faut passer au suivant
  async function essayer(modele: string): Promise<string | null> {
    const suivant = (raison: string, pauseMs: number, detail = "") => {
      derniere = `${modele} : ${raison}`;
      if (pauseMs) enPause.set(modele, Date.now() + pauseMs);
      console.warn(`Gemini ${derniere}, modèle suivant`, detail.slice(0, 200));
      return null;
    };
    const envoyer = (config: Record<string, unknown>, morceaux: unknown[]) =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: morceaux }], generationConfig: config }),
        signal: AbortSignal.timeout(Math.min(delaiMs, Math.max(resteMs(), 1_000))),
      });
    try {
      // JSON imposé par le schéma
      let r = await envoyer({ responseMimeType: "application/json", responseJsonSchema: schema, temperature }, parts);

      // Si l'API refuse le schéma (format qui change selon les versions), on le met dans le texte
      if (r.status === 400) {
        const detail = await r.text();
        console.warn(`Gemini (${modele}) refuse le schéma, nouvel essai sans :`, detail.slice(0, 300));
        // Si c'est le nombre d'images par seconde qu'il refuse, on lui laisse son réglage habituel
        const simples = /fps|video_?metadata/i.test(detail)
          ? parts.map((p) => { const q = { ...(p as Record<string, unknown>) }; delete q.video_metadata; return q; }) : parts;
        const avecSchema = [...simples, { text: "Réponds UNIQUEMENT avec un objet JSON qui respecte ce schéma :\n" + JSON.stringify(schema) }];
        r = await envoyer({ responseMimeType: "application/json", temperature }, avecSchema);
      }

      if (!r.ok) {
        const detail = await r.text();
        // Clé refusée : ce serait pareil avec tous les modèles
        if (r.status === 401 || (r.status === 400 && /api.?key/i.test(detail))) throw new Error(`Gemini refuse la clé (${r.status}) : ${detail.slice(0, 200)}`);
        if (r.status === 429) return suivant("quota épuisé", PAUSE_LONGUE_MS, detail);
        if (r.status >= 500) return suivant(`saturé (${r.status})`, PAUSE_SATURE_MS, detail);
        // Introuvable, interdit ou demande refusée : inutile de lui redemander la même chose
        abandonnes.add(modele);
        return suivant(`a répondu ${r.status}`, r.status === 404 ? PAUSE_LONGUE_MS : 0, detail);
      }
      const j = await r.json();
      const texte = (j?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
      if (!texte.trim()) { vide = true; abandonnes.add(modele); return suivant("réponse vide", 0); }
      if (modele !== GEMINI_MODEL) console.warn(`Aide générée avec le modèle de secours ${modele}`);
      enPause.delete(modele);
      return texte;
    } catch (e) {
      if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError")) return suivant("pas de réponse à temps", PAUSE_LONGUE_MS);
      if (e instanceof TypeError || e instanceof SyntaxError) return suivant("connexion coupée", PAUSE_SATURE_MS, e.message);
      throw e;
    }
  }

  for (let tour = 0; tour <= ATTENTES_MS.length; tour++) {
    for (const modele of ordreModeles(GEMINI_MODELES, enPause, Date.now(), rapide)) {
      if (abandonnes.has(modele)) continue;
      if (resteMs() < minimumMs) throw new GeminiSature(derniere || "plus de temps pour réessayer");
      const texte = await essayer(modele);
      if (texte !== null) return texte;
    }
    if (abandonnes.size === GEMINI_MODELES.length) break;
    if (tour < ATTENTES_MS.length) await new Promise((ok) => setTimeout(ok, ATTENTES_MS[tour]));
  }
  if (vide && abandonnes.size === GEMINI_MODELES.length) throw new GeminiVide("Gemini n'a renvoyé aucun texte (contenu bloqué ou réponse vide).");
  throw new GeminiSature(derniere);
}
