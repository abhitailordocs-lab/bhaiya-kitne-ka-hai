// Judges a learner's spoken/typed Hindi with Gemini and returns short, specific feedback.
// The app falls back to a rule-based grader if this endpoint fails, so learning never blocks on AI.
const MODELS = [process.env.TEXT_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"].filter(Boolean);
const PROMPT_VERSION = "v3"; // v3: English-speaking learner; feedback may only use the 3 taught sentences (review: never test or suggest untaught words). v2: price complaints count as bargaining (eval false reject c24)
const LANGS = { en: "English", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", bn: "Bengali" };
const MOVES = ["ask_price", "ask_total", "bargain", "accept", "other"];

const SYSTEM = `You are a warm, precise Hindi tutor. The learner is an adult English speaker, a complete beginner, who has just moved to a Hindi-speaking city and is learning to shop at a vegetable or fruit stall. The seller is always a man.
The learner has been taught exactly three sentences: "Bhaiya, yeh kitne ka hai?" (How much is this?), "Thoda kam kijiye." (Please make it a little less.), "Theek hai, de dijiye." (Okay, please give it to me.). They know no other Hindi.
You will get: the move(s) the learner was asked to perform, the situation, and what they said. Their input may come from speech recognition (Devanagari or Roman letters, with transcription noise) or typing (misspellings likely). Judge MEANING and core structure, be lenient on spelling, accent and transcription noise.

Moves:
- ask_price: asking the price of an item. Correct examples: "Bhaiya, yeh kitne ka hai?", "yeh kitne ka hai", "kitne ki hai", "kitne ke hain", "kya rate hai", "kitne ka diya". The key part is "kitne ka/ki/ke hai". NOT correct: "kitne kaisa hai" or "yeh kaisa hai" (kaisa = how/what kind, so it asks what something is like, not its price); "kya hai" (what is it); "kahaan hai" (where is it); English-only sentences ("what is the price"), since the goal is Hindi. A small slip like "kitna ka hai" still counts.
- ask_total: asking for the total bill: "Kitna hua?", "kul kitna hua", "kitne hue".
- bargain: asking for a lower price: "Thoda kam kijiye", "thoda kam karo", "kam kar do", "kuch kam kijiye". Saying the price is too high also counts, because that is how shoppers in India open a bargain: "bahut mehenga hai", "mehenga hai bhaiya", "zyada hai", "itna zyada?". Asking for MORE quantity ("thoda aur dijiye") is NOT bargaining.
- accept: agreeing to buy: "Theek hai, de dijiye", "theek hai", "de do", "haan, de dijiye", "chalo theek hai".
- other: anything else.

Rules:
- move = the move the utterance actually performs (pick the best match across all alternatives provided).
- correct = true only if move is one of the expected moves AND a Hindi listener at a stall would understand it.
- Politeness: "kijiye/dijiye" is polite; "karo/do" is casual but acceptable (mention the polite form once as a tip).
- If the learner skipped "Bhaiya", still correct; you may tip to add it.
- Never mention "Didi", numbers, "kitna hua", or any Hindi word outside the three taught sentences, except to quote what the learner said.
- feedback: at most 2 short sentences, simple English, warm and specific. If correct: name one thing they did well or give one tip. If not correct: quote the key word they got wrong, say what their sentence actually means, then what to change. Always respond to what THEY said, never generic praise. Never mention scores, AI, or transcription.
- feedback must be plain English a beginner understands. When suggesting what to say, use only one of the three taught sentences.
- better: exactly one of the three taught sentences, whichever fits THIS situation. Give Roman (r), Devanagari (d) and English meaning (en).`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    move: { type: "STRING", enum: MOVES },
    correct: { type: "BOOLEAN" },
    feedback: { type: "STRING" },
    better: { type: "OBJECT", properties: { r: { type: "STRING" }, d: { type: "STRING" }, en: { type: "STRING" } }, required: ["r", "d", "en"] },
  },
  required: ["move", "correct", "feedback", "better"],
};

export default async (req) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const selftest = req.method === "GET" && new URL(req.url).searchParams.get("selftest") === "1";
  if (!apiKey) return json({ error: "not configured", hasKey: false }, selftest ? 200 : 503);
  // GET ?selftest=1 runs one fixed example and reports which model answered (or the error), for debugging.
  if (req.method === "GET" && new URL(req.url).searchParams.get("selftest") === "1") {
    const r = await judge(apiKey, ["ask_price"], "A male vegetable seller.", ["भैया यह कितने कैसा है"]);
    return json(r.ok ? { ok: true, model: r.model, result: r.out } : { ok: false, errors: r.errors }, 200);
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body; try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const expected = [].concat(body.expected || []).filter((m) => MOVES.includes(m));
  const texts = [].concat(body.texts || []).map((t) => String(t).slice(0, 160)).filter(Boolean).slice(0, 3);
  const situation = String(body.situation || "").slice(0, 300);
  const lang = LANGS[body.lang] ? body.lang : "en";
  if (!expected.length || !texts.length) return json({ error: "missing fields" }, 400);

  const r = await judge(apiKey, expected, situation, texts, lang);
  if (r.ok) return json({ ...r.out, model: r.model, promptVersion: PROMPT_VERSION });
  console.error("evaluate failed", r.errors.join(" || "));
  return json({ error: "ai unavailable" }, 502);
};

async function judge(apiKey, expected, situation, texts, lang = "en") {
  const user = `Expected move(s): ${expected.join(" or ")}
Situation: ${situation}
Learner said (best guess first, alternatives after): ${texts.map((t) => `"${t}"`).join(" | ")}${lang !== "en" ? `
Write "feedback" and "better.en" in ${LANGS[lang]} (native script), simple and warm, because that is the learner's mother tongue. Keep every Hindi word in Roman letters inside quotes, untranslated. "better.r" and "better.d" stay Hindi.` : ""}`;
  const errors = [];
  const deadline = Date.now() + 8500; // stay inside the function time limit
  for (const model of MODELS) {
    try {
      const gen = { temperature: 0.2, responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 1024 };
      if (model.startsWith("gemini-2.5")) gen.thinkingConfig = { thinkingBudget: 0 };
      const left = deadline - Date.now(); if (left < 1500) { errors.push(`${model} skipped: out of time`); break; }
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), left);
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: gen }),
      });
      clearTimeout(timer);
      if (!r.ok) { errors.push(`${model} ${r.status} ${(await r.text()).slice(0, 300)}`); continue; }
      const j = await r.json();
      const raw = j?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || "").join("") || "";
      const out = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim());
      if (typeof out.correct !== "boolean") { errors.push(`${model} bad shape: ${raw.slice(0, 120)}`); continue; }
      return { ok: true, model, out };
    } catch (e) { errors.push(`${model} ${e.name}: ${e.message}`); }
  }
  return { ok: false, errors };
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
export const config = { path: "/api/evaluate" };
