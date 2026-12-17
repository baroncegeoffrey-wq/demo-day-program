// Program : l'appel à l'API Gemini, partagé par les fonctions generer-aides et chercher-idees.
// Réessaie si Gemini est saturé (503) ou limite le débit (429), passe aux modèles de secours,
// sans dépasser le temps qu'une fonction Supabase a pour répondre.
//
// Secrets : GEMINI_API_KEY (obligatoire), GEMINI_MODEL, GEMINI_MODEL_SECOURS (facultatifs)

export const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.6-flash";
// Chaque modèle a son propre quota gratuit : si l'un est à sec (429) ou indisponible, on passe au suivant.
const RELAIS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const GEMINI_MODELES = [...new Set([GEMINI_MODEL, ...(Deno.env.get("GEMINI_MODEL_SECOURS") ?? "").split(",").map((m) => m.trim()), ...RELAIS].filter(Boolean))];

// Gemini peut être saturé (503) ou limiter le débit (429) : on réessaie, sans dépasser le temps
// qu'une fonction Supabase a pour répondre.
const BUDGET_TOTAL_MS = 120_000; // au-delà, on abandonne et on répond proprement
const ATTENTES_MS = [2_000, 6_000]; // pauses entre les essais sur un même modèle

// Un modèle qui ne répond pas, ou dont le quota est épuisé, passe en dernier pendant 5 minutes : on ne l'attend pas à chaque appel.
// Exemple du 17/12 : gemini-3.6-flash ne répondait plus. L'app l'attendait 3 fois 60 s au lieu de passer au suivant.
const PAUSE_MODELE_MS = 5 * 60_000;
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
  let derniere = "";
  // Un seul essai ne prend jamais tout le temps : il en reste pour le modèle suivant
  const delaiMs = rapide ? 12_000 : Math.min(60_000, Math.round(budgetMs * 0.55));
  const minimumMs = rapide ? 4_000 : 15_000;

  for (const modele of ordreModeles(GEMINI_MODELES, enPause, debut, rapide)) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`;
    const envoyer = (config: Record<string, unknown>, morceaux: unknown[]) =>
      fetch(url, {
        method: "POST",
        headers: { "x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: morceaux }], generationConfig: config }),
        signal: AbortSignal.timeout(Math.min(delaiMs, Math.max(resteMs(), 1_000))),
      });

    for (let essai = 0; essai <= ATTENTES_MS.length; essai++) {
      if (resteMs() < minimumMs) throw new GeminiSature(derniere || "plus de temps pour réessayer");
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

        // Quota épuisé ou modèle inconnu : inutile d'insister sur ce modèle, on passe au suivant
        if (r.status === 429 || r.status === 404) {
          derniere = `${modele} : ${r.status === 429 ? "quota épuisé" : "modèle introuvable"}`;
          console.warn(`Gemini ${derniere}, modèle suivant`, (await r.text()).slice(0, 200));
          enPause.set(modele, Date.now() + PAUSE_MODELE_MS);
          break;
        }
        if ([500, 503, 504].includes(r.status)) {
          derniere = `${modele} : ${r.status}`;
          console.warn(`Gemini saturé (${derniere}), essai ${essai + 1}`, (await r.text()).slice(0, 200));
        } else {
          if (!r.ok) throw new Error(`Gemini (${modele}) a répondu ${r.status} : ${(await r.text()).slice(0, 300)}`);
          const j = await r.json();
          const texte = (j?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
          if (!texte) throw new GeminiVide("Gemini n'a renvoyé aucun texte (contenu bloqué ou réponse vide).");
          if (modele !== GEMINI_MODEL) console.warn(`Aide générée avec le modèle de secours ${modele}`);
          return texte;
        }
      } catch (e) {
        if (!(e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError"))) throw e;
        // Il ne répond pas : insister ferait attendre pour rien, on passe au modèle suivant
        derniere = `${modele} : pas de réponse à temps`;
        console.warn(`Gemini trop lent (${derniere}), modèle suivant`);
        enPause.set(modele, Date.now() + PAUSE_MODELE_MS);
        break;
      }
      if (essai < ATTENTES_MS.length) await new Promise((ok) => setTimeout(ok, ATTENTES_MS[essai]));
    }
  }
  throw new GeminiSature(derniere);
}
