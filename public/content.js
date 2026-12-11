// All learning content lives here, so it can be reviewed without touching app logic.
// v3 scope (after review): ONE learner (English speaker new to a Hindi-speaking city),
// THREE sentences, nothing else. Prices are always shown as digits (₹40), never taught or tested.
// Rule: every Hindi line the learner hears, reads or says in a test must be one of the three
// sentences below (see auditCoverage() at the bottom, which checks this).

// Every Hindi line: r = Roman letters (primary), d = Devanagari (for audio + optional reading), en = meaning.
const S1 = {
  key: "ask", move: "ask_price",
  r: "Bhaiya, yeh kitne ka hai?", d: "भैया, यह कितने का है?",
  en: "How much is this, brother?",
  when: "Say this when you want to know the price. Point at the thing as you say it.",
  sayPrompt: "You want to know how much something costs. What do you say?",
  words: [["Bhaiya", "brother. It's how you politely call any male shopkeeper"], ["yeh", "this"], ["kitne ka hai?", "how much is it?"]],
  careful: "Watch out for “kaisa” (how) and “kya” (what). They don't ask the price.",
  tiles: ["Bhaiya,", "yeh", "kitne", "ka", "hai?"], decoys: ["kaisa", "kya"],
};
const S2 = {
  key: "less", move: "bargain",
  r: "Thoda kam kijiye.", d: "थोड़ा कम कीजिए।",
  en: "Please make it a little cheaper.",
  when: "Say this when the price feels too high. Don't worry, it isn't rude. Shopkeepers expect it.",
  sayPrompt: "The price feels too high. What do you say?",
  words: [["Thoda", "a little"], ["kam", "less"], ["kijiye", "please (the polite way)"]],
  tiles: ["Thoda", "kam", "kijiye."], decoys: ["zyada", "hai"],
};
const S3 = {
  key: "ok", move: "accept",
  r: "Theek hai, de dijiye.", d: "ठीक है, दे दीजिए।",
  en: "Okay, please give it to me.",
  when: "Say this when you're happy with the price and want to buy.",
  sayPrompt: "The price is good and you want to buy. What do you say?",
  words: [["Theek hai", "okay"], ["de dijiye", "please give it to me"]],
  tiles: ["Theek", "hai,", "de", "dijiye."], decoys: ["kam", "kitne"],
};
const SENTENCES = [S1, S2, S3];
const BY_KEY = { ask: S1, less: S2, ok: S3 };
// Kept for grader.js and evals.html.
const PHRASES = { askBhaiya: S1, askDidi: S1, less: S2, ok: S3, total: S1 };

const MEANINGS = [S1.en, S2.en, S3.en];
const WHENS = ["You want to know the price", "The price feels too high", "You're happy and want to buy"];

// ---------- Tests: two forms of equal difficulty ----------
// Each learner gets one form as the quick check and the other as the final check, in random order,
// so a before/after gain can't come from one form being easier.
// Both forms have the same six slots: 2 listening, 2 reading, 2 speaking.
const FORM_A = [
  { id: "A_listen_meaning", skill: "listen", type: "listen", audio: S2, prompt: "What does this mean?", options: MEANINGS, answer: S2.en },
  { id: "A_listen_when", skill: "listen", type: "listen", audio: S1, prompt: "When would you say this?", options: WHENS, answer: WHENS[0] },
  { id: "A_read_ok", skill: "read", type: "choose", prompt: "₹30 a kilo sounds fair, and you want to buy. What would you say?", options: [S3.r, S2.r, "Bhaiya, yeh kaisa hai?"], answer: S3.r },
  { id: "A_read_ask", skill: "read", type: "choose", prompt: "You spot some fresh onions and want to know the price. What would you say?", options: [S1.r, "Bhaiya, yeh kaisa hai?", "Bhaiya, yeh kya hai?"], answer: S1.r },
  { id: "A_speak_ask", skill: "speak", type: "speak", move: "ask_price", prompt: "You're pointing at some potatoes. How would you ask the price?", situation: "A male vegetable seller; the learner is pointing at potatoes and should ask the price." },
  { id: "A_speak_less", skill: "speak", type: "speak", move: "bargain", prompt: "He says apples are ₹120 a kilo. That's too much! Ask him to make it a little cheaper.", situation: "A male fruit seller quoted 120 rupees a kilo for apples; the learner should ask for a lower price." },
];
const FORM_B = [
  { id: "B_listen_meaning", skill: "listen", type: "listen", audio: S3, prompt: "What does this mean?", options: MEANINGS, answer: S3.en },
  { id: "B_listen_when", skill: "listen", type: "listen", audio: S2, prompt: "When would you say this?", options: WHENS, answer: WHENS[1] },
  { id: "B_read_less", skill: "read", type: "choose", prompt: "Bananas are ₹80 a dozen. That feels like too much. What would you say?", options: [S2.r, S3.r, "Bhaiya, yeh kya hai?"], answer: S2.r },
  { id: "B_read_ask", skill: "read", type: "choose", prompt: "You spot some ripe mangoes and want to know the price. What would you say?", options: [S1.r, "Bhaiya, yeh kya hai?", "Bhaiya, yeh kaisa hai?"], answer: S1.r },
  { id: "B_speak_ask", skill: "speak", type: "speak", move: "ask_price", prompt: "You're pointing at some tomatoes. How would you ask the price?", situation: "A male vegetable seller; the learner is pointing at tomatoes and should ask the price." },
  { id: "B_speak_less", skill: "speak", type: "speak", move: "bargain", prompt: "He says onions are ₹60 a kilo. That's too much! Ask him to make it a little cheaper.", situation: "A male vegetable seller quoted 60 rupees a kilo for onions; the learner should ask for a lower price." },
];

// "Mix it up": practice for the listening and choosing skills the final check tests, with feedback,
// all three sentences mixed so the learner has to tell them apart. Different combinations from the tests.
const MIX = [
  { id: "M_listen_meaning", type: "listen", audio: S1, prompt: "What does this mean?", options: MEANINGS, answer: S1.en,
    why: "“Kitne ka hai?” is the part that asks “how much”." },
  { id: "M_choose_less", type: "choose", prompt: "He says tomatoes are ₹50 a kilo. You think that's too much. What would you say?", options: [S2.r, S3.r, S1.r], answer: S2.r,
    why: "“Thoda kam kijiye” asks him to bring the price down." },
  { id: "M_listen_when", type: "listen", audio: S3, prompt: "When would you say this?", options: WHENS, answer: WHENS[2],
    why: "“Theek hai, de dijiye” means “okay, please give it to me”. You say it when you're ready to buy." },
];

// A 1-minute check the next day, to see if it stuck.
const RECALL = [
  { id: "R_listen", skill: "listen", type: "listen", audio: S2, prompt: "What does this mean?", options: MEANINGS, answer: S2.en },
  { id: "R_read", skill: "read", type: "choose", prompt: "The price sounds fair and you want to buy. What would you say?", options: [S3.r, S1.r, "Bhaiya, yeh kaisa hai?"], answer: S3.r },
  { id: "R_speak", skill: "speak", type: "speak", move: "ask_price", prompt: "You're pointing at some carrots. How would you ask the price?", situation: "A male vegetable seller; the learner points at carrots and should ask the price." },
];

// ---------- The shop: uses only the three sentences ----------
// The shopkeeper speaks Hindi; what he says is always shown in English with the price in digits,
// so the learner is never tested on something we didn't teach.
const SHOP = {
  seller: "Ramesh bhaiya",
  turns: [
    { move: "ask_price", hint: S1, task: "Point at the tomatoes and ask the price.",
      reply: { r: "Chaalees rupaye kilo.", d: "चालीस रुपये किलो।", en: "₹40 a kilo." } },
    { move: "bargain", hint: S2, task: "₹40 feels a bit much. Ask him to make it a little cheaper.",
      reply: { r: "Achha, aapke liye tees rupaye.", d: "अच्छा, आपके लिए तीस रुपये।", en: "Okay, ₹30 for you." } },
    { move: "accept", hint: S3, task: "₹30 is fair. Tell him you'll take it.",
      reply: { r: "Ye lijiye, phir aaiyega!", d: "ये लीजिए, फिर आइएगा!", en: "Here you go. Come again!" } },
  ],
};

// Every line that can be spoken, so /warm.html can pre-generate audio (no waiting for learners).
function allSpeakableLines() {
  const lines = [...SENTENCES];
  SHOP.turns.forEach((t) => lines.push(t.reply));
  const seen = new Set();
  return lines.filter((l) => !seen.has(l.d) && seen.add(l.d));
}

// Check: every Hindi line a test or the shop asks the learner to understand or say is one we taught.
function auditCoverage() {
  const taught = new Set(SENTENCES.map((s) => s.r));
  const distractors = new Set(["Bhaiya, yeh kaisa hai?", "Bhaiya, yeh kya hai?"]); // wrong options, never the answer
  const problems = [];
  [...FORM_A, ...FORM_B, ...RECALL].forEach((q) => {
    if (q.audio && !taught.has(q.audio.r)) problems.push(q.id + ": untaught audio");
    if (q.type === "choose") q.options.forEach((o) => { if (!taught.has(o) && !distractors.has(o)) problems.push(q.id + ": untaught option " + o); });
    if (q.type === "choose" && !taught.has(q.answer)) problems.push(q.id + ": answer not taught");
  });
  MIX.forEach((q) => {
    if (q.audio && !taught.has(q.audio.r)) problems.push(q.id + ": untaught audio");
    if (q.type === "choose") q.options.forEach((o) => { if (!taught.has(o)) problems.push(q.id + ": untaught option " + o); });
  });
  SHOP.turns.forEach((t) => { if (!taught.has(t.hint.r)) problems.push("shop: untaught expected line"); });
  return problems;
}
