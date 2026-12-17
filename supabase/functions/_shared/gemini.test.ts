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

// 4. Tous muets : une erreur claire, jamais d'attente sans fin
appels.length = 0;
repond = (_m, s) => muet(s);
await assert.rejects(() => appelerGemini([], {}, { rapide: true, budgetMs: 40_000 }), GeminiSature);
assert.equal(appels.length, 4);

// 5. La pause se termine
assert.deepEqual(ordreModeles(["a", "b-lite"], new Map([["a", 10]]), 5), ["b-lite", "a"]);
assert.deepEqual(ordreModeles(["a", "b-lite"], new Map([["a", 10]]), 11), ["a", "b-lite"]);
clearInterval(garde);
console.log("5 tests Gemini OK");
