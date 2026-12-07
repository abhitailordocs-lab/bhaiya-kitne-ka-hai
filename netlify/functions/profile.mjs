// Meera's analysis: Gemini reads HOW the learner answered (what they typed, hesitation, replays,
// "not sure"), not just the score, and explains their level per skill and the plan, in their language.
const MODELS = [process.env.TEXT_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"].filter(Boolean);
const LANGS = { en: "English", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", bn: "Bengali" };
const LEVEL = ["Beginner", "Building", "Confident"];
const STEP = {
  hear_phrase: "listen to the key sentence first", chunks: "learn it part by part", build: "build it from word tiles",
  say: "say it out loud with feedback", didi: "Didi vs Bhaiya", numbers: "learn six price numbers", drill: "listening drill with slow audio",
  sentences: "catch prices inside full shop sentences", reply: "bargain, accept and ask the total, one at a time", reply_all: "bargain, accept and total together",
};

const SYSTEM = `You are Meera, a warm, sharp Hindi tutor. The learner is an adult from South India learning to shop at vegetable stalls in Hindi.
You get their answers to a short check: for each question the skill (listening, reading, speaking), whether it was right, "not sure", what they typed or said, seconds taken, audio replays.
Analyse HOW they answered, not just the score: e.g. caught "pachaas" but missed "bees"; typed "kitna" for "kitne"; replayed audio 3 times; slow and unsure on reading; spoke in English.
Rules:
- "summary": 2 short sentences. Name their strongest and weakest skill with one concrete piece of evidence from their answers. Warm, never judgemental, no scores or percentages.
- "plan": 2 or 3 very short items (max 10 words each) saying what you'll do for THEM, matching the planned steps you are given. For the final analysis, give 2 next steps for real life instead.
- Write in {LANG} using its native script, simple everyday words, grammatically correct. Keep Hindi words in Roman letters in quotes (e.g. "kitne ka hai", "Bhaiya").
- Never mention AI, data or analysis.`;

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return json({ error: "not configured" }, 503);
  let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const lang = LANGS[b.lang] ? b.lang : "en";
  const trim = (arr) => [].concat(arr || []).slice(0, 8).map((a) => ({ skill: a.skill, question: String(a.question || "").slice(0, 160), correct: !!a.correct, notSure: !!a.unsure, answer: a.answer ? String(a.answer).slice(0, 80) : null, seconds: a.seconds, replays: a.replays }));
  const lv = (L) => L ? Object.fromEntries(Object.entries(L).map(([k, v]) => [k === "listen" ? "listening" : k === "read" ? "reading" : "speaking", LEVEL[v] || "?"])) : null;
  const user = b.phase === "post"
    ? `FINAL analysis. First language: ${b.firstLanguage}. Levels before: ${JSON.stringify(lv(b.levels))}. Levels after: ${JSON.stringify(lv(b.levelsAfter))}. Confidence before/after (1-5): ${JSON.stringify(b.confidence)}.
Answers in the final check: ${JSON.stringify(trim(b.answersAfter))}
Answers in the first check: ${JSON.stringify(trim(b.answers))}
Summarise their progress with evidence, then 2 next steps for real life.`
    : `STARTING analysis. First language: ${b.firstLanguage}. Levels: ${JSON.stringify(lv(b.levels))}.
Answers: ${JSON.stringify(trim(b.answers))}
Planned steps for them: ${JSON.stringify([].concat(b.plan || []).map((k) => STEP[k] || k))}`;

  const deadline = Date.now() + 9000;
  for (const model of MODELS) {
    const left = deadline - Date.now(); if (left < 1500) break;
    try {
      const gen = { temperature: 0.4, responseMimeType: "application/json", maxOutputTokens: 800,
        responseSchema: { type: "OBJECT", properties: { summary: { type: "STRING" }, plan: { type: "ARRAY", items: { type: "STRING" } } }, required: ["summary", "plan"] } };
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), left);
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM.replace("{LANG}", LANGS[lang]) }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: gen }),
      });
      clearTimeout(t);
      if (!r.ok) continue;
      const j = await r.json();
      const raw = j?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || "").join("") || "";
      const out = JSON.parse(raw);
      if (out.summary) return json({ summary: out.summary, plan: (out.plan || []).slice(0, 3), model });
    } catch {}
  }
  return json({ error: "ai unavailable" }, 502);
};

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
export const config = { path: "/api/profile" };
