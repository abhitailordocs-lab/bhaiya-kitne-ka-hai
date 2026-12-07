// Translates the module's English explanations into the learner's mother tongue with Gemini.
// Same idea as Supernova teaching English through Indian languages, applied in reverse.
// Every string is translated once per language and cached in Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const LANGS = { ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", bn: "Bengali" };
const MODELS = [process.env.TRANSLATE_MODEL, "gemini-3.5-flash", "gemini-3.5-flash-lite"].filter(Boolean);

const rules = (language) => `You translate short explanations in a Hindi-learning app into ${language}, for an adult beginner whose mother tongue is ${language} and who is learning Hindi to shop at vegetable stalls.
Rules:
- Context: these are short instructions, button-like labels and tutor lines shown on a phone screen while the learner practises. The learner reads ${language} comfortably.
- Write what a native ${language} speaker would naturally say, not a word-for-word translation. Use correct grammar, natural word order and sentence structure for ${language}. Prefer short, everyday spoken ${language} (the way people talk and text in cities today), never formal, literary or bookish words.
- Read every translation once more as a native speaker before answering, and fix anything awkward, ungrammatical or unnatural.
- Keep every Hindi word or phrase that is written in Roman letters EXACTLY as written, untranslated (e.g. Bhaiya, Didi, yeh, kitne ka hai, Kitna hua, Thoda kam kijiye, chaalees, rupaye, kilo, sabzi wala, Meera). Keep their quotes.
- Keep ₹ amounts, digits and HTML tags such as <b>…</b> exactly, around the matching words.
- Return a JSON array with exactly one translation per input string, in the same order.`;

export default async (req) => {
  let body;
  const u = new URL(req.url);
  if (req.method === "GET" && u.searchParams.get("selftest") === "1") {
    body = { lang: u.searchParams.get("lang") || "ta", strings: ["One sentence works at almost every shop. <b>Pehle suniye</b> (listen first), then look at the parts.", "If the seller is a woman"] };
  } else {
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  }
  const lang = String(body.lang || "");
  if (!LANGS[lang]) return json({ error: "unsupported language" }, 400);
  const strings = [...new Set([].concat(body.strings || []).map(String).filter((x) => x && x.length <= 500))].slice(0, 40);
  if (!strings.length) return json({ map: {} });

  const store = getStore("translations");
  const key = (s) => `v2/${lang}/${createHash("sha1").update(s).digest("hex")}`; // v2: better prompt after Telugu tester feedback
  const map = {};
  await Promise.all(strings.map(async (s) => { try { const v = await store.get(key(s)); if (v) map[s] = v; } catch {} }));
  const missing = strings.filter((s) => !(s in map));
  if (!missing.length) return json({ map, cached: true });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return json({ map, error: "not configured" });
  const deadline = Date.now() + 9000;
  const errors = [];
  for (const model of MODELS) {
    const left = deadline - Date.now(); if (left < 2000) break;
    const isLast = model === MODELS[MODELS.length - 1];
    try {
      // Give the stronger model up to 5.5s, so a faster model always has time to answer.
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), isLast ? left : Math.min(left - 3000, 5500));
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: rules(LANGS[lang]) }] },
          contents: [{ role: "user", parts: [{ text: JSON.stringify(missing) }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json", responseSchema: { type: "ARRAY", items: { type: "STRING" } } },
        }),
      });
      clearTimeout(timer);
      if (!r.ok) { errors.push(`${model} ${r.status}`); continue; }
      const j = await r.json();
      const raw = j?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || "").join("") || "";
      const out = JSON.parse(raw);
      if (!Array.isArray(out) || out.length !== missing.length) { errors.push(`${model} length mismatch`); continue; }
      await Promise.all(missing.map(async (s, i) => { map[s] = String(out[i]); try { await store.set(key(s), map[s]); } catch {} }));
      return json({ map, model });
    } catch (e) { errors.push(`${model} ${e.name}`); }
  }
  console.error("translate failed", errors.join(" | "));
  return json({ map, error: "partial", detail: errors.join(" | ") });
};

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
export const config = { path: "/api/translate" };
