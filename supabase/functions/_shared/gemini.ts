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
const DELAI_ESSAI_MS = 60_000;   // un appel Gemini ne doit pas attendre plus
const BUDGET_TOTAL_MS = 120_000; // au-delà, on abandonne et on répond proprement
const ATTENTES_MS = [2_000, 6_000]; // pauses entre les essais sur un même modèle

export class GeminiSature extends Error {}
// Gemini a répondu, mais sans texte (contenu bloqué ou réponse vide)
export class GeminiVide extends Error {}

// temperature : 0 pour observer (toujours la même réponse), 0,7 pour écrire. budgetMs : temps total accordé.
export async function appelerGemini(parts: unknown[], schema: unknown, { temperature = 0.7, budgetMs = BUDGET_TOTAL_MS } = {}): Promise<string> {
  const debut = Date.now();
  const resteMs = () => budgetMs - (Date.now() - debut);
  let derniere = "";

  for (const modele of GEMINI_MODELES) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`;
    const envoyer = (config: Record<string, unknown>, morceaux: unknown[]) =>
      fetch(url, {
        method: "POST",
        headers: { "x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: morceaux }], generationConfig: config }),
        signal: AbortSignal.timeout(Math.min(DELAI_ESSAI_MS, Math.max(resteMs(), 1_000))),
      });

    for (let essai = 0; essai <= ATTENTES_MS.length; essai++) {
      if (resteMs() < 15_000) throw new GeminiSature(derniere || "plus de temps pour réessayer");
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
        derniere = `${modele} : pas de réponse en ${DELAI_ESSAI_MS / 1000} s`;
        console.warn(`Gemini trop lent (${derniere}), essai ${essai + 1}`);
      }
      if (essai < ATTENTES_MS.length) await new Promise((ok) => setTimeout(ok, ATTENTES_MS[essai]));
    }
  }
  throw new GeminiSature(derniere);
}
