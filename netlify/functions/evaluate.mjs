// Judges a learner's spoken/typed Hindi with Gemini and returns short, specific feedback.
// The app falls back to a rule-based grader if this endpoint fails, so learning never blocks on AI.
const MODELS = [process.env.TEXT_MODEL, "gemini-2.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite"].filter(Boolean);
const MOVES = ["ask_price", "ask_total", "bargain", "accept", "other"];

const SYSTEM = `You are a warm, precise Hindi tutor. The learner is an adult beginner from South India (they may speak Tamil, Telugu, Kannada, Malayalam) learning to shop in Hindi at a vegetable or fruit stall.
You will get: the move(s) the learner was asked to perform, the situation, and what they said. Their input may come from speech recognition (Devanagari or Roman letters, with transcription noise) or typing (misspellings likely). Judge MEANING and core structure, be lenient on spelling, accent and transcription noise.

Moves:
- ask_price: asking the price of an item. Correct examples: "Bhaiya, yeh kitne ka hai?", "yeh kitne ka hai", "kitne ki hai", "kitne ke hain", "kya rate hai", "kitne ka diya". An English-only sentence ("what is the price") is NOT correct, the goal is Hindi.
- ask_total: asking for the total bill: "Kitna hua?", "kul kitna hua", "kitne hue".
- bargain: asking for a lower price: "Thoda kam kijiye", "thoda kam karo", "kam kar do", "kuch kam kijiye".
- accept: agreeing to buy: "Theek hai, de dijiye", "theek hai", "de do", "haan, de dijiye", "chalo theek hai".
- other: anything else.

Rules:
- move = the move the utterance actually performs (pick the best match across all alternatives provided).
- correct = true only if move is one of the expected moves AND a Hindi listener at a stall would understand it.
- Politeness: "kijiye/dijiye" is polite; "karo/do" is casual but acceptable (mention the polite form once as a tip).
- If the seller is a woman and the learner says "Bhaiya", still correct, but tip: use "Didi".
- If the learner skipped the address word (no Bhaiya/Didi), still correct; you may tip to add it.
- feedback: at most 2 short sentences, simple English, warm and specific. If correct: name one thing they did well or give one tip. If not correct: say what their sentence actually means or does, then what to change. Never mention scores, AI, or transcription.
- better: the single most natural model line for THIS situation, using only beginner words from: Bhaiya, Didi, yeh, kitne ka hai, kitna hua, thoda kam kijiye, theek hai, de dijiye, numbers das/bees/tees/chaalees/pachaas/sau, rupaye, kilo. Give Roman (r), Devanagari (d) and English meaning (en).`;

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
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return json({ error: "not configured" }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const expected = [].concat(body.expected || []).filter((m) => MOVES.includes(m));
  const texts = [].concat(body.texts || []).map((t) => String(t).slice(0, 160)).filter(Boolean).slice(0, 3);
  const situation = String(body.situation || "").slice(0, 300);
  if (!expected.length || !texts.length) return json({ error: "missing fields" }, 400);

  const user = `Expected move(s): ${expected.join(" or ")}
Situation: ${situation}
Learner said (best guess first, alternatives after): ${texts.map((t) => `"${t}"`).join(" | ")}`;

  let lastErr = "";
  for (const model of MODELS) {
    try {
      const gen = { temperature: 0.2, responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 400 };
      if (model.startsWith("gemini-2.5")) gen.thinkingConfig = { thinkingBudget: 0 };
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: gen }),
      });
      clearTimeout(timer);
      if (!r.ok) { lastErr = `${model} ${r.status} ${(await r.text()).slice(0, 200)}`; continue; }
      const j = await r.json();
      const raw = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      const out = JSON.parse(raw);
      if (typeof out.correct !== "boolean") { lastErr = `${model} bad shape`; continue; }
      return json({ ...out, model });
    } catch (e) { lastErr = `${model} ${e.message}`; }
  }
  console.error("evaluate failed", lastErr);
  return json({ error: "ai unavailable" }, 502);
};

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
export const config = { path: "/api/evaluate" };
