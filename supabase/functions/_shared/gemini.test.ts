// Lancer : node --experimental-strip-types supabase/functions/_shared/gemini.test.ts
import assert from "node:assert/strict";

(globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => (k === "GEMINI_API_KEY" ? "x" : undefined) } };
const vrai = AbortSignal.timeout.bind(AbortSignal);
const delais: number[] = [];
AbortSignal.timeout = (ms: number) => { delais.push(ms); return vrai(Math.min(ms, 30)); }; // les délais passent en accéléré
const appels: string[] = [];
let repond: (modele: string, signal: AbortSignal) => Promise<Response>;
globalThis.fetch = ((url: string, o: RequestInit) => {
  const m = /models\/([^:]+):/.exec(url)![1];
  appels.push(m);
  return repond(m, o.signal as AbortSignal);
}) as typeof fetch;
console.warn = () => {};
const garde = setInterval(() => {}, 10); // garde Node en vie pendant les délais
const { appelerGemini, ordreModeles, GeminiSature } = await import("./gemini.ts");

const ok = () => Promise.resolve(Response.json({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }));
const muet = (s: AbortSignal) => new Promise<Response>((_, non) => s.addEventListener("abort", () => non(s.reason)));

// 1. Le bug du 17/12 : 3.6 Flash ne répond pas. Un seul essai, puis le modèle suivant.
repond = (m, s) => (m === "gemini-3.6-flash" ? muet(s) : ok());
assert.equal(await appelerGemini([], {}), "{}");
assert.deepEqual(appels, ["gemini-3.6-flash", "gemini-3.5-flash"]);
assert.equal(delais[0], 60_000);

// 2. L'appel suivant ne l'attend plus
appels.length = 0;
await appelerGemini([], {});
assert.deepEqual(appels, ["gemini-3.5-flash"]);

// 3. Une légende : les modèles légers d'abord, 12 s au plus
appels.length = 0; delais.length = 0;
await appelerGemini([], {}, { rapide: true, budgetMs: 40_000 });
assert.deepEqual(appels, ["gemini-3.5-flash-lite"]);
assert.equal(delais[0], 12_000);

// 4. Tous muets : un tour complet, puis une erreur claire (jamais d'attente sans fin)
appels.length = 0;
repond = (_m, s) => muet(s);
await assert.rejects(() => appelerGemini([], {}, { rapide: true, budgetMs: 5_000 }), GeminiSature);
assert.equal(new Set(appels).size, 4);

// 5. Saturé, à sec, introuvable ou vide : chaque fois le modèle suivant, sans insister
for (const panne of [503, 500, 429, 404, 403, "vide", "coupure"] as const) {
  const { appelerGemini: neuf } = await import("./gemini.ts?" + panne); // module neuf : aucune pause en mémoire
  appels.length = 0;
  repond = (m) => m !== "gemini-3.6-flash" ? ok()
    : panne === "coupure" ? Promise.reject(new TypeError("réseau"))
    : Promise.resolve(panne === "vide" ? Response.json({ candidates: [] }) : new Response("{}", { status: panne }));
  assert.equal(await neuf([], {}), "{}", String(panne));
  assert.deepEqual(appels, ["gemini-3.6-flash", "gemini-3.5-flash"], String(panne));
}

// 6. Tous saturés au premier tour, puis l'un revient : on l'a au second tour
{
  const { appelerGemini: neuf } = await import("./gemini.ts?retour");
  appels.length = 0;
  repond = () => (appels.length <= 4 ? Promise.resolve(new Response("{}", { status: 503 })) : ok());
  assert.equal(await neuf([], {}), "{}");
  assert.equal(appels.length, 5);
}

// 7. Clé refusée : on le dit tout de suite, changer de modèle n'y ferait rien
{
  const { appelerGemini: neuf } = await import("./gemini.ts?cle");
  appels.length = 0;
  repond = () => Promise.resolve(new Response("API key invalid", { status: 401 }));
  await assert.rejects(() => neuf([], {}), /refuse la clé/);
  assert.equal(appels.length, 1);
}

// 8. La pause se termine
assert.deepEqual(ordreModeles(["a", "b-lite"], new Map([["a", 10]]), 5), ["b-lite", "a"]);
assert.deepEqual(ordreModeles(["a", "b-lite"], new Map([["a", 10]]), 11), ["a", "b-lite"]);
clearInterval(garde);
console.log("8 tests Gemini OK");
